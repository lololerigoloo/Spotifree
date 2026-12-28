const fs = require('node:fs/promises');
const path = require('node:path');
const dotenv = require('dotenv');
const { HTTP_STATUS } = require('../utils/http');

const TIMEOUT = 15000;
const MAX_HISTORY = 50;
const RATE_LIMIT = 429;
const DEFAULT_DELAY = 60;
const SECOND = 1000;

class SpotifyService {
    constructor(env = process.env, request = globalThis.fetch) {
        this.request = request;
        this.clientId = env.SPOTIFY_CLIENT_ID || env.CLIENT_ID;
        this.clientSecret = env.SPOTIFY_CLIENT_SECRET || env.CLIENT_SECRET;
        this.refreshToken = env.SPOTIFY_REFRESH_TOKEN;
        this.accessToken = env.SPOTIFY_ACCESS_TOKEN;
        this.configuredToken = env.SPOTIFY_REFRESH_TOKEN;
        this.reloadEnv = env === process.env;
        this.refreshing = null;
        this.retryAt = 0;
    }

    async refresh() {
        if (!this.refreshing) {
            this.refreshing = this.requestToken().finally(() => {
                this.refreshing = null;
            });
        }
        return this.refreshing;
    }

    async requestToken() {
        if (!this.clientId || !this.clientSecret || !this.refreshToken) {
            throw new Error('Configure CLIENT_ID, CLIENT_SECRET et SPOTIFY_REFRESH_TOKEN dans .env');
        }

        const auth = Buffer.from(this.clientId + ':' + this.clientSecret).toString('base64');
        const response = await this.request('https://accounts.spotify.com/api/token', {
            method: 'POST',
            headers: { Authorization: 'Basic ' + auth },
            body: new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: this.refreshToken,
            }),
            signal: AbortSignal.timeout(TIMEOUT),
        });
        this.checkLimit(response);
        const data = await response.json();
        if (!response.ok || !data.access_token) {
            throw new Error(
                data.error === 'invalid_grant'
                    ? 'Reconnecte ton compte sur http://127.0.0.1:3000/login.'
                    : 'Échec du renouvellement Spotify (HTTP ' + response.status + ')'
            );
        }
        this.accessToken = data.access_token;
        if (data.refresh_token) this.refreshToken = data.refresh_token;
    }

    checkLimit(response) {
        if (response.status === RATE_LIMIT) {
            const seconds = Number(response.headers.get('Retry-After')) || DEFAULT_DELAY;
            this.retryAt = Date.now() + seconds * SECOND;
            throw new Error('Quota Spotify atteint. Reprise après ' + new Date(this.retryAt).toISOString());
        }
    }

    async get(path, retry = true) {
        if (Date.now() < this.retryAt) throw new Error('Quota Spotify en attente de renouvellement.');
        if (!this.accessToken) await this.refresh();
        const response = await this.request('https://api.spotify.com/v1/' + path, {
            headers: { Authorization: 'Bearer ' + this.accessToken },
            signal: AbortSignal.timeout(TIMEOUT),
        });
        this.checkLimit(response);
        if (response.status === HTTP_STATUS.NO_CONTENT) return null;
        if (response.ok) return response.json();
        const data = await response.json().catch(() => null);
        if (response.status === HTTP_STATUS.FORBIDDEN || /permission|scope/i.test(data?.error?.message)) {
            throw new Error(
                'Accès Spotify refusé. Ouvre http://127.0.0.1:3000/login pour autoriser la lecture et l’historique.'
            );
        }
        if (response.status === HTTP_STATUS.UNAUTHORIZED && retry) {
            await this.refresh();
            return this.get(path, false);
        }
        throw new Error('Spotify HTTP ' + response.status);
    }

    // Le script de connexion peut renouveler les permissions pendant que le serveur tourne.
    async reloadToken() {
        if (!this.reloadEnv) return;
        const file = await fs
            .readFile(path.join(process.env.SPOTIFREE_DATA_DIR || path.join(__dirname, '..'), '.env'), 'utf8')
            .catch(() => null);
        const token = file && dotenv.parse(file).SPOTIFY_REFRESH_TOKEN;
        if (token && token !== this.configuredToken) {
            this.configuredToken = token;
            this.refreshToken = token;
            this.accessToken = null;
        }
    }

    async getRecentlyPlayed(limit = MAX_HISTORY) {
        await this.reloadToken();
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_HISTORY) {
            throw new RangeError('La limite doit être un entier entre 1 et 50.');
        }
        const data = await this.get('me/player/recently-played?limit=' + limit);
        if (!Array.isArray(data?.items)) throw new Error('Historique Spotify indisponible.');
        return data.items;
    }

    async isPlaying() {
        const data = await this.get('me/player/currently-playing');
        if (data === null) return false;
        if (typeof data.is_playing !== 'boolean') throw new Error('État de lecture inconnu.');
        return data.is_playing;
    }

    async searchTracks(query) {
        await this.reloadToken();
        const params = new URLSearchParams({ q: query, type: 'track', limit: '10' });
        const data = await this.get('search?' + params);
        return (data?.tracks?.items || [])
            .filter((t) => t?.id && !t.is_local && t.is_playable !== false)
            .map((t) => ({
                spotify_id: t.id,
                title: t.name,
                artist: t.artists.map((a) => a.name).join(', '),
                album: t.album.name,
                cover_url: t.album.images?.[0]?.url,
                duration: t.duration_ms,
            }));
    }

    async getTrack(id) {
        await this.reloadToken();
        return this.get('tracks/' + id);
    }

    async artistGenres(id) {
        const artist = await this.get('artists/' + id);
        return artist?.genres || [];
    }

    async searchGenre(genre, offset) {
        const params = new URLSearchParams({
            q: 'genre:"' + genre + '"',
            type: 'track',
            limit: '10',
            offset,
        });
        const result = await this.get('search?' + params);
        return (result?.tracks?.items || []).filter((t) => t?.id && t.is_playable !== false);
    }

    async searchArtist(artist, offset) {
        const params = new URLSearchParams({
            q: 'artist:"' + artist.name.replaceAll('"', '') + '"',
            type: 'track',
            limit: '10',
            offset,
        });
        const data = await this.get('search?' + params);
        return (data?.tracks?.items || []).filter(
            (t) =>
                t?.artists?.some((a) =>
                    artist.id ? a.id === artist.id : a.name.toLowerCase() === artist.name.toLowerCase()
                ) && t.is_playable !== false
        );
    }
}

module.exports = SpotifyService;
