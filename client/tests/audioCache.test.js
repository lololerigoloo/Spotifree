import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioCache, upcoming, neighbors } from '../src/services/audioCache.js';

const response = (length = 3) =>
    new Response('mp3', { headers: { 'Content-Length': String(length), 'Content-Type': 'audio/mpeg' } });
test('Le cache suit la file mélangée et les modes de répétition', () => {
    const queue = ['c', 'a', 'd', 'b'].map((audio_url) => ({ audio_url }));
    assert.deepEqual(upcoming(queue, 0, 0), ['a', 'd']);
    assert.deepEqual(upcoming(queue, 2, 0), ['b']);
    assert.deepEqual(upcoming(queue, 3, 1), ['c', 'a']);
    assert.deepEqual(upcoming(queue, 1, 2), []);
});
test('Le titre prêt est lisible sans réseau et la fenêtre avance', async () => {
    const calls = [];
    const cache = new AudioCache(async (url) => {
        calls.push(url);
        return response();
    });
    await cache.prepare(['a', 'b']);
    const src = cache.source('a');
    assert.equal(await (await fetch(src)).text(), 'mp3');
    await cache.prepare(['b', 'c']);
    assert.deepEqual(calls, ['a', 'b', 'c']);
    cache.dispose();
    await assert.rejects(fetch(src));
});
test('Changer de mix annule le téléchargement en cours', async () => {
    let signal;
    const cache = new AudioCache(async (url, options) => {
        if (url !== 'a') return response();
        signal = options.signal;
        return new Promise((resolve, reject) =>
            signal.addEventListener('abort', () => reject(signal.reason))
        );
    });
    const first = cache.prepare(['a', 'b']);
    await cache.prepare(['c']);
    await first;
    assert.ok(signal.aborted);
    assert.deepEqual([...cache.files.keys()], ['c']);
    cache.dispose();
});
test('Lecture directe en cas de panne, de fichier incomplet ou trop lourd', async () => {
    const cache = new AudioCache(async (url) => {
        if (url === 'a') throw Error();
        return response(url === 'b' ? 4 : 30000000);
    });
    await cache.prepare(['a', 'b']);
    assert.equal(cache.source('a'), 'a');
    assert.equal(cache.source('b'), 'b');
    await cache.prepare(['c']);
    assert.equal(cache.source('c'), 'c');
});

test('Revenir au titre précédent réutilise le MP3 sans nouvelle requête', async () => {
    const requests = [];
    const cache = new AudioCache(async (url) => {
        requests.push(url);
        return response();
    });
    await cache.prepare(['a', 'b']);
    cache.source('a');
    cache.source('b');
    await cache.prepare(['c', 'a']);
    assert.match(cache.source('a'), /^blob:/);
    assert.deepEqual(requests, ['a', 'b', 'c']);
    cache.dispose();
});

test('Le cache suit les voisins visibles même en bout de file', () => {
    const q = ['a', 'b', 'c', 'd'].map((audio_url) => ({ audio_url }));
    assert.deepEqual(neighbors(q, 0, 0), ['b', 'd', 'c']);
    assert.deepEqual(neighbors(q, 3, 0), ['a', 'c']);
    assert.deepEqual(neighbors(q.slice(0, 2), 0, 0), ['b']);
});
