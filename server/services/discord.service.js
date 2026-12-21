const { readFileSync } = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const { HTTP_STATUS } = require('../utils/http');

const ENV_FILE = path.join(__dirname, '../.env');
const GROUP_MS = 30000;
const TIMEOUT_MS = 10000;
const SECOND = 1000;
const MAX_EMBEDS = 10;
const MAX_QUEUE = 500;
const MAX_TRIES = 3;
const RATE_LIMIT = 429;
const GREEN = 0x1ed760;
const TITLE_LIMIT = 180;
const TEXT_LIMIT = 170;
const MINUTE = 60;
const GB = 1_000_000_000;
const WARNING_COLOR = 0xfbbf24;

function configReader() {
    // Node charge aussi .env dans process.env au démarrage. Ne pas réutiliser
    // cette ancienne valeur si la ligne du fichier est supprimée ensuite.
    let fromFile = false;
    return () => {
        try {
            const value = dotenv.parse(readFileSync(ENV_FILE)).DISCORD_WEBHOOK_URL;
            if (value !== undefined) fromFile = true;
            if (fromFile) return value;
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
        return fromFile ? undefined : process.env.DISCORD_WEBHOOK_URL;
    };
}

function parseHook(value) {
    const url = new URL(value);
    if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.port ||
        !/^(?:(?:canary|ptb)\.)?discord(?:app)?\.com$/.test(url.hostname) ||
        !/^\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w.-]+\/?$/.test(url.pathname)
    )
        throw new Error();
    const thread = url.searchParams.get('thread_id');
    url.hash = '';
    url.search = '?wait=true';
    if (thread) {
        if (!/^\d+$/.test(thread)) throw new Error();
        url.searchParams.set('thread_id', thread);
    }
    return url.href;
}

// Les trois textes plafonnés gardent dix fiches sous la limite Discord de 6 000 caractères.
function label(value, limit = TEXT_LIMIT) {
    return String(value || '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[\\*_~`|<>[\]]/g, '\\$&')
        .slice(0, limit)
        .toWellFormed();
}

function embed(track) {
    const seconds = Math.floor(track.duration / SECOND);
    const duration =
        seconds > 0 ? Math.floor(seconds / MINUTE) + ':' + String(seconds % MINUTE).padStart(2, '0') : '';
    const card = {
        color: GREEN,
        title: label(track.title, TITLE_LIMIT),
        url: 'https://open.spotify.com/track/' + encodeURIComponent(track.spotify_id),
        description:
            '**' + label(track.artist) + '**\n' + [label(track.album), duration].filter(Boolean).join(' · '),
    };
    if (/^https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+$/.test(track.cover_image_url))
        card.thumbnail = { url: track.cover_image_url };
    return card;
}

class DiscordService {
    constructor({ config = configReader(), request = globalThis.fetch } = {}) {
        this.config = config;
        this.request = request;
        this.pending = new Map();
        this.warning = null;
        this.hook = null;
        this.timer = null;
        this.active = null;
        this.lastError = null;
        this.lastSentAt = null;
        this.tries = 0;
        this.blockedUntil = 0;
        this.stopping = false;
    }

    refresh() {
        let hook = null;
        let invalid = false;
        try {
            const value = this.config()?.trim();
            if (value) hook = parseHook(value);
        } catch {
            invalid = true;
        }
        if (this.hook !== hook) {
            // Un changement de salon ne doit pas transférer les anciens messages.
            this.pending.clear();
            this.warning?.resolve(false);
            this.warning = null;
            clearTimeout(this.timer);
            this.timer = null;
            this.hook = hook;
            this.tries = this.blockedUntil = 0;
            this.lastSentAt = this.lastError = null;
        }
        if (!hook) this.lastError = invalid ? 'DISCORD_WEBHOOK_URL invalide ou inaccessible.' : null;
        return hook;
    }

    status() {
        return {
            enabled: Boolean(this.refresh()),
            pending: this.pending.size,
            storageAlertPending: Boolean(this.warning),
            lastSentAt: this.lastSentAt,
            lastError: this.lastError,
        };
    }

    added(track) {
        if (this.stopping || !this.refresh() || track.file_path || !track.spotify_id) return;
        if (this.pending.size >= MAX_QUEUE) {
            this.lastError = 'File Discord pleine.';
            return;
        }
        this.pending.set(track.spotify_id, embed(track));
        this.schedule();
    }

    async warnStorage(usedBytes, limitBytes) {
        if (this.stopping || !this.refresh() || this.warning) return false;
        const go = (bytes) => (bytes / GB).toLocaleString('fr-CA', { maximumFractionDigits: 2 }) + ' Go';
        const card = {
            color: WARNING_COLOR,
            title: 'Spotifree · Seuil de 80 % atteint',
            description:
                go(usedBytes) +
                ' utilisés sur ' +
                go(limitBytes) +
                '. Les téléchargements se mettent en pause à la limite. Les titres enregistrés restent disponibles.',
        };
        return new Promise((resolve) => {
            this.warning = { card, resolve };
            this.flush();
        });
    }

    schedule() {
        if (this.stopping || this.timer || this.active || (!this.pending.size && !this.warning)) return;
        const retryDelay = this.blockedUntil - Date.now();
        const delay =
            retryDelay > 0 ? retryDelay : this.warning || this.pending.size >= MAX_EMBEDS ? 0 : GROUP_MS;
        this.timer = setTimeout(() => this.flush(), delay);
        this.timer.unref();
    }

    flush() {
        clearTimeout(this.timer);
        this.timer = null;
        if (this.active) return this.active;
        const hook = this.refresh();
        if (!hook || (!this.pending.size && !this.warning)) return;
        if (this.blockedUntil > Date.now()) return this.schedule();
        const batch = this.warning ? [] : Array.from(this.pending.entries()).slice(0, MAX_EMBEDS);
        this.active = this.send(hook, batch).finally(() => {
            this.active = null;
            this.schedule();
        });
        return this.active;
    }

    async send(hook, batch) {
        const count = batch.length;
        const warning = this.warning;
        const body = {
            content: warning
                ? '⚠️ Stockage local'
                : count === 1
                  ? '🎵 Nouveau titre sur Spotifree'
                  : '🎵 ' + count + ' nouveaux titres sur Spotifree',
            allowed_mentions: { parse: [] },
            embeds: warning ? [warning.card] : batch.map(([, card]) => card),
        };
        let response;
        let retry = 0;
        try {
            response = await this.request(hook, {
                method: 'POST',
                redirect: 'error',
                signal: AbortSignal.timeout(TIMEOUT_MS),
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (response.status === RATE_LIMIT) {
                const data = await response.json().catch(() => ({}));
                retry = Number(response.headers.get('Retry-After')) || Number(data?.retry_after) || 1;
            } else {
                await response.body?.cancel();
            }
        } catch {
            // Ne jamais relayer les erreurs réseau brutes, elles peuvent contenir le secret.
        }
        if (hook !== this.hook) return;
        if (response?.ok) {
            this.lastError = null;
            this.lastSentAt = new Date();
        } else if (retry) {
            this.blockedUntil = Date.now() + Math.max(1, retry) * SECOND;
            this.lastError = 'Limite Discord atteinte, nouvel essai programmé.';
            return;
        } else {
            this.lastError = response ? 'Discord HTTP ' + response.status : 'Discord inaccessible.';
            if ((!response || response.status >= HTTP_STATUS.SERVER_ERROR) && ++this.tries < MAX_TRIES) {
                this.blockedUntil = Date.now() + SECOND * 2 ** this.tries;
                return;
            }
        }
        this.tries = 0;
        if (warning) {
            warning.resolve(Boolean(response?.ok));
            this.warning = null;
        }
        for (const [id] of batch) this.pending.delete(id);
    }

    async stop() {
        this.stopping = true;
        clearTimeout(this.timer);
        await this.active;
        while ((this.pending.size || this.warning) && !this.tries && this.blockedUntil <= Date.now()) {
            await this.flush();
            if (this.lastError) break;
        }
        this.warning?.resolve(false);
    }
}

module.exports = DiscordService;
