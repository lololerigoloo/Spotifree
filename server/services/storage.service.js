const fs = require('node:fs/promises');
const path = require('node:path');
const { HTTP_STATUS } = require('../utils/http');

const GB = 1_000_000_000;
const WARNING = 0.8;
const MIN_FREE = 2_147_483_648;
const RESCAN_MS = 60_000;
const SCAN_WORKERS = 12;

function paused(message) {
    return Object.assign(new Error(message), { status: HTTP_STATUS.INSUFFICIENT_STORAGE });
}

async function sizeOf(file) {
    try {
        const entry = await fs.lstat(file);
        return entry.isFile() ? entry.size : 0;
    } catch (error) {
        if (error.code === 'ENOENT') return 0;
        throw error;
    }
}

// Les fichiers en cours de conversion dans .tmp-* ne sont pas encore publiés.
async function measure(root) {
    const entries = await fs.readdir(root, { withFileTypes: true });
    let total = 0;
    async function scan() {
        while (entries.length) {
            const entry = entries.pop();
            const file = path.join(root, entry.name);
            if (entry.isFile() && /\.(mp3|jpe?g)$/i.test(entry.name)) {
                const size = await sizeOf(file);
                total += size;
            }
            if (!entry.isDirectory() || entry.name.startsWith('.tmp-')) continue;
            let files;
            try {
                files = await fs.readdir(file, { withFileTypes: true });
            } catch (error) {
                if (error.code === 'ENOENT') continue;
                throw error;
            }
            for (const item of files) {
                if (!item.isFile() || !/\.(mp3|jpe?g)$/i.test(item.name)) continue;
                const size = await sizeOf(path.join(file, item.name));
                total += size;
            }
        }
    }
    await Promise.all(Array.from({ length: SCAN_WORKERS }, scan));
    return total;
}

class StorageService {
    constructor(root, { limitGB = process.env.STORAGE_LIMIT_GB ?? '100', discord } = {}) {
        this.root = root;
        this.limitBytes = Math.round(Number(limitGB) * GB);
        if (!Number.isSafeInteger(this.limitBytes) || this.limitBytes <= 0)
            throw new Error('STORAGE_LIMIT_GB doit être un nombre positif en Go.');
        this.discord = discord;
        this.marker = path.join(root, '.spotifree-storage-alert');
        this.usedBytes = 0;
        this.blocked = false;
        this.warned = false;
        this.sending = false;
        this.nextScan = 0;
        this.lock = Promise.resolve();
    }

    // Même verrou pour les inventaires et les écritures des quatre workers et des imports.
    exclusive(work) {
        const task = this.lock.then(work);
        this.lock = task.catch(() => {});
        return task;
    }

    async update(force = false) {
        if (force || Date.now() >= this.nextScan) {
            await fs.mkdir(this.root, { recursive: true });
            const used = await measure(this.root);
            if (used < this.usedBytes) this.blocked = false;
            this.usedBytes = used;
            if (!this.nextScan) this.warned = (await sizeOf(this.marker)) > 0;
            this.nextScan = Date.now() + RESCAN_MS;
            await this.notify();
        }
        const stats = await fs.statfs(this.root);
        const diskLow = stats.bavail * stats.bsize < MIN_FREE;
        const { usedBytes, limitBytes } = this;
        const full = usedBytes >= limitBytes || this.blocked;
        return {
            usedBytes,
            limitBytes,
            warning: usedBytes >= limitBytes * WARNING,
            diskLow,
            full,
            paused: full || diskLow,
        };
    }

    async notify() {
        if (this.usedBytes < this.limitBytes * WARNING) {
            if (this.warned) await fs.rm(this.marker, { force: true });
            this.warned = false;
            return;
        }
        if (!this.discord || this.warned || this.sending) return;
        this.sending = true;
        // L'envoi réseau reste hors du verrou de publication. Mémoriser uniquement après confirmation.
        this.discord
            .warnStorage(this.usedBytes, this.limitBytes)
            .then((sent) =>
                this.exclusive(async () => {
                    this.sending = false;
                    if (!sent || this.usedBytes < this.limitBytes * WARNING) return;
                    this.warned = true;
                    await fs.writeFile(this.marker, '80%\n');
                })
            )
            .catch(() => {
                this.sending = false;
            });
    }

    inspect(force = false) {
        return this.exclusive(() => this.update(force));
    }

    async check() {
        const status = await this.inspect();
        this.ensureSpace(status);
    }

    ensureSpace({ full, diskLow }) {
        if (diskLow) throw paused('Moins de 2 Gio libres sur le disque.');
        if (full) throw paused('Limite de stockage de Spotifree atteinte.');
    }

    publish(temp, target, signal) {
        return this.exclusive(async () => {
            this.ensureSpace(await this.update());
            const delta = (await fs.stat(temp)).size - (await sizeOf(target));
            if (this.usedBytes + delta > this.limitBytes) {
                this.blocked = true;
                throw paused('Le prochain fichier dépasserait la limite de stockage.');
            }
            signal.throwIfAborted();
            await fs.rename(temp, target);
            this.usedBytes += delta;
            await this.notify();
        });
    }
}

module.exports = StorageService;
