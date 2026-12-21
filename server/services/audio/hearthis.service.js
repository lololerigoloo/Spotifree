const saveAudio = require('./catalog-file');

const SEARCH = 'https://api-v2.hearthis.at/search/';
const SEARCH_TIMEOUT = 15000;
const DOWNLOAD_TIMEOUT = 90000;
const SECOND = 1000;
const RATE_LIMIT = 429;
const DEFAULT_WAIT = 60;
const REDIRECT = 301;
const FOUND = 302;
const MAX_REDIRECTS = 3;
const clean = (text) =>
    (text || '')
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, '');
const enabled = (value) => value === true || value === 1 || value === '1';
const disabled = (value) => value === false || value === 0 || value === '0';

function selectHearThis(track, entries) {
    const title = clean(track.title);
    const artist = clean(track.artist.split(', ')[0]);
    if (!title || !artist || !(track.duration > 0)) return;
    const delta = (song) => Math.abs(Number(song.duration) - track.duration / SECOND);
    return entries
        .filter((song) => {
            if (
                !enabled(song?.downloadable) ||
                !disabled(song.private) ||
                !disabled(song.fan_exclusive_download) ||
                !disabled(song.selling) ||
                enabled(song.is_live) ||
                !(song.duration > 0) ||
                delta(song) > 2
            )
                return false;
            const name = clean(song.title);
            if (clean(song.user?.username) !== artist || (name !== title && name !== artist + title))
                return false;
            // Ne suivre que le bouton de téléchargement de cette piste, jamais un flux ou un lien externe.
            const page = /^https:\/\/hearthis\.at(\/[\w.-]+\/[\w.-]+\/)$/i.exec(song.permalink_url);
            return (
                page &&
                ['hearthis.app', 'hearthis.at'].some(
                    (host) => song.download_url === 'https://' + host + page[1] + 'download/'
                )
            );
        })
        .sort((a, b) => delta(a) - delta(b))[0];
}

class HearThis {
    constructor(request) {
        this.request = request;
        this.retryAfter = 0;
    }

    async get(url, signal) {
        if (Date.now() < this.retryAfter) throw new Error('Quota hearthis.at temporairement atteint.');
        const response = await this.request(url, { signal, redirect: 'manual' });
        if (response.status === RATE_LIMIT) {
            const delay = Number(response.headers.get('retry-after')) || DEFAULT_WAIT;
            this.retryAfter = Date.now() + delay * SECOND;
        }
        if (!response.ok && response.status !== REDIRECT && response.status !== FOUND) {
            await response.body?.cancel();
            throw new Error('hearthis.at HTTP ' + response.status);
        }
        return response;
    }

    async download(track, target, signal) {
        const search = new URL(SEARCH);
        search.search = new URLSearchParams({
            type: 'tracks',
            t: track.artist + ' ' + track.title,
            count: '20',
        });
        const result = await this.get(search, AbortSignal.any([signal, AbortSignal.timeout(SEARCH_TIMEOUT)]));
        if (!result.ok) throw new Error('Redirection de recherche hearthis.at inattendue.');
        const entries = await result.json();
        if (entries?.success === false && entries.message === 'No results found') return null;
        if (entries?.message === 'limit reached') {
            this.retryAfter = Date.now() + DEFAULT_WAIT * SECOND;
            throw new Error('Quota hearthis.at temporairement atteint.');
        }
        if (!Array.isArray(entries)) throw new Error('Catalogue hearthis.at indisponible.');
        const song = selectHearThis(track, entries);
        if (!song) return null;
        const timeout = AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_TIMEOUT)]);
        let url = new URL(song.download_url);
        for (let i = 0; i <= MAX_REDIRECTS; i++) {
            const response = await this.get(url, timeout);
            if (response.ok) {
                await saveAudio(response, target, timeout);
                return song.permalink_url;
            }
            await response.body?.cancel();
            const location = response.headers.get('location');
            if (!location) break;
            url = new URL(location, url);
            const fileHost = /^stream\d+\.hearthis\.at$/.test(url.hostname) && url.pathname === '/index.php';
            if (
                url.protocol !== 'https:' ||
                url.username ||
                url.password ||
                url.port ||
                (!fileHost && url.href !== song.permalink_url + 'download/')
            )
                break;
        }
        throw new Error('Redirection hearthis.at inattendue.');
    }
}

module.exports = HearThis;
module.exports.selectHearThis = selectHearThis;
