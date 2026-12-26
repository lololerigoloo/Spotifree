import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LibraryApi } from '../src/services/libraryApi.js';
import { getPageTracks } from '../src/utils/collections.js';

test('la bibliothèque charge les écoutes par pages et conserve la jauge du serveur', async () => {
    const status = { storage: { limitBytes: 100000000000, usedBytes: 12 } };
    const responses = new Map([
        ['/crawler/tracks', [{ id: 1 }]],
        ['/crawler/status', status],
        ['/history?limit=100&offset=0', [{ id: 2 }]],
        ['/history?limit=100&offset=100', [{ id: 3 }]],
    ]);
    const api = new LibraryApi('', async (path) => Response.json(responses.get(path)));
    assert.deepEqual(await api.load(2, new AbortController().signal), {
        tracks: [{ id: 1 }],
        status,
        history: [{ id: 2 }, { id: 3 }],
        more: false,
    });
});

test('la relance et l’import utilisent les bonnes routes et seul l’import transmet le fichier', async () => {
    const api = new LibraryApi('/api', (path, options) => ({ path, ...options }));
    assert.deepEqual(api.recover(8), { path: '/api/tracks/8/retry', credentials: 'include', method: 'POST' });
    const file = new Blob(['audio']);
    assert.deepEqual(api.recover(8, file), {
        path: '/api/tracks/8/import',
        credentials: 'include',
        method: 'POST',
        body: file,
        headers: { 'Content-Type': 'audio/mpeg' },
    });
});

test('la recherche, l’ordre des albums et les écoutes répétées préservent la collection initiale', () => {
    const a = { id: 1, title: 'Étincelle', track_number: 2 };
    const b = { id: 2, artist: 'Artiste', track_number: 1 };
    const catalog = { tracks: [a, b], listened: [a, b, b], recent: [a, b] };
    assert.deepEqual(getPageTracks('search', catalog, { query: 'etincelle' }), [a]);
    assert.deepEqual(getPageTracks('album', catalog, { album: catalog }), [b, a]);
    assert.deepEqual(getPageTracks('replay', catalog, {}), [b, a]);
    assert.deepEqual(catalog.tracks, [a, b]);
    assert.deepEqual(catalog.recent, [a, b]);
});
