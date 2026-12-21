const saveAudio = require('./catalog-file');

const API = 'https://api.audius.co/v1/tracks/';
const SEARCH_TIMEOUT = 15000;
const DOWNLOAD_TIMEOUT = 90000;
const SECOND = 1000;
const DEFAULT_RETRY_SECONDS = 60;
const TOO_MANY_REQUESTS = 429;
const TEMPORARY_REDIRECT = 302;
const isRedirect = (response) => response.status === TEMPORARY_REDIRECT;

const clean = (s) =>
    (s || '')
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, '');

function selectAudius(track, entries) {
    const name = clean(track.title);
    const artist = clean(track.artist.split(', ')[0]);
    if (!name || !artist || !(track.duration > 0)) return;
    const delta = (song) => Math.abs(song.duration - track.duration / SECOND);
    return entries
        .filter(
            (song) =>
                song?.is_downloadable === true &&
                !song.is_download_gated &&
                !song.download_conditions &&
                song.access?.download === true &&
                !song.is_unlisted &&
                /^[a-zA-Z0-9]+$/.test(song.id || '') &&
                song.duration > 0 &&
                delta(song) <= 2 &&
                clean(song.title) === name &&
                [song.user?.name, song.user?.handle].some((a) => clean(a) === artist)
        )
        .sort((a, b) => delta(a) - delta(b))[0];
}

class Audius {
    constructor(request) {
        this.request = request;
        this.retryAfter = 0;
    }

    async get(url, signal) {
        if (Date.now() < this.retryAfter) throw new Error('Quota Audius temporairement atteint.');
        const response = await this.request(url, { signal, redirect: 'manual' });
        if (response.status === TOO_MANY_REQUESTS) {
            const seconds = Number(response.headers.get('Retry-After')) || DEFAULT_RETRY_SECONDS;
            this.retryAfter = Date.now() + seconds * SECOND;
        }
        if (!response.ok && !isRedirect(response)) {
            await response.body?.cancel();
            throw new Error('Audius HTTP ' + response.status);
        }
        return response;
    }

    async download(track, target, signal) {
        const search = new URL(API + 'search');
        search.search = new URLSearchParams({
            query: track.artist.split(', ')[0] + ' ' + track.title,
            only_downloadable: 'true',
            limit: '20',
            app_name: 'Spotifree',
        });
        const result = await this.get(search, AbortSignal.any([signal, AbortSignal.timeout(SEARCH_TIMEOUT)]));
        if (!result.ok) throw new Error('Réponse de recherche Audius inattendue.');
        const { data } = await result.json();
        if (!Array.isArray(data)) throw new Error('Catalogue Audius indisponible.');
        const song = selectAudius(track, data);
        if (!song) return null;

        // L’API choisit le serveur de fichiers. Ne jamais réutiliser un lien fourni par le profil.
        const timeout = AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_TIMEOUT)]);
        let response = await this.get(API + song.id + '/download?app_name=Spotifree', timeout);
        if (isRedirect(response)) {
            await response.body?.cancel();
            const location = new URL(response.headers.get('location'));
            if (
                location.protocol !== 'https:' ||
                location.username ||
                location.password ||
                location.port ||
                !/^\/tracks\/cidstream\/[a-zA-Z0-9]+$/.test(location.pathname)
            )
                throw new Error('Redirection Audius inattendue.');
            response = await this.get(location, timeout);
        }
        await saveAudio(response, target, timeout);
        return /^\/[\w.-]+\/[\w.-]+$/.test(song.permalink)
            ? 'https://audius.co' + song.permalink
            : API + song.id;
    }
}

module.exports = Audius;
module.exports.selectAudius = selectAudius;
