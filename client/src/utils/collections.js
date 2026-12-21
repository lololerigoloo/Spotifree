import { clean } from './music.js';

// Éviter de filtrer et de trier toute la bibliothèque pour les pages non affichées.
export function getPageTracks(page, catalog, { key, query, liked, album, artist, playlist }) {
    const { tracks, ids, listened, recent, mixes } = catalog;
    switch (page) {
        case 'tracks':
            return tracks;
        case 'history':
            return listened;
        case 'liked':
            return ids(liked);
        case 'daily':
            return mixes[Number(key)] ?? [];
        case 'recovery':
            return catalog.missing;
        case 'discover':
            return tracks.filter((t) => t.discovery);
        case 'mix':
            return catalog.mix;
        case 'new':
            return tracks.slice(0, 30);
        case 'replay': {
            const counts = new Map();
            for (const item of listened) counts.set(item.id, (counts.get(item.id) || 0) + 1);
            return [...recent].sort((a, b) => counts.get(b.id) - counts.get(a.id)).slice(0, 20);
        }
        case 'album':
            return album?.tracks.slice().sort((a, b) => a.track_number - b.track_number) ?? [];
        case 'artist':
            return artist?.tracks ?? [];
        case 'playlist':
            return ids(playlist?.ids ?? []);
        case 'search': {
            const term = clean(query);
            return tracks.filter((t) => clean([t.title, t.artist, t.album].join(' ')).includes(term));
        }
        default:
            return [];
    }
}
