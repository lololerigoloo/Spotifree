import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    clean,
    dailyMix,
    groupTracks,
    mixesFor,
    playableTracks,
    time,
    unique,
    varied,
} from '../src/utils/music.js';
import { media } from '../src/services/libraryApi.js';

const songs = Array.from({ length: 60 }, (_, n) => ({
    id: n,
    spotify_id: 'T' + n,
    discovery: Boolean(n % 2),
    album_id: n % 3,
    artist: n % 2 ? 'A, B' : 'B',
    album: 'Album ' + (n % 3),
    audio_url: n === 3 ? null : '/audio/' + n,
}));

test('le mix quotidien alterne les sources, exclut les MP3 absents et plafonne à 30', () => {
    const mix = dailyMix(songs);
    assert.deepEqual(mix, dailyMix([...songs].reverse()));
    assert.equal(mix.length, 30);
    assert.equal(new Set(mix).size, 30);
    assert.ok(mix.every((s, i) => s.audio_url && s.discovery === Boolean(i % 2)));
    assert.deepEqual(dailyMix([]), []);
    assert.equal(dailyMix(songs.slice(0, 4)).length, 3);
});
test('les collaborations sont attribuées aux deux artistes et les albums restent groupés', () => {
    assert.deepEqual(
        groupTracks(songs, true).map((g) => g.tracks.length),
        [30, 60]
    );
    assert.deepEqual(
        groupTracks(songs, false).map((g) => g.tracks.length),
        [20, 20, 20]
    );
});
test('la recherche ignore les accents et les titres récents restent uniques', () => {
    assert.equal(clean(' ÉCOUTER '), 'ecouter');
    assert.deepEqual(unique([songs[2], songs[1], songs[2]]), [songs[2], songs[1]]);
    assert.equal(time(125.5), '2:05');
    assert.equal(media('/tracks/1/audio'), 'http://127.0.0.1:5020/tracks/1/audio');
});

test('les sélections, les raccourcis et les mix ne proposent que des MP3 disponibles', () => {
    const all = songs.map((t) => ({ ...t, download_status: t.id === 0 ? 'failed' : 'completed' }));
    const ready = playableTracks(all);
    assert.equal(ready.length, 58);
    const mixes = mixesFor(ready, ready.slice(0, 5));
    assert.equal(mixes.length, 2);
    assert.equal(new Set(mixes.flat().map((t) => t.id)).size, ready.length);
    assert.ok(
        [...mixes.flat(), ...varied(ready)].every((t) => t.audio_url && t.download_status === 'completed')
    );
    assert.equal(varied(ready, 1).length, 1);
    assert.deepEqual(mixesFor([], []), []);
});
