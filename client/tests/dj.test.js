import test from 'node:test';
import assert from 'node:assert/strict';
import { djLibrary, djMatches, djOrder, djSuggestions } from '../src/utils/dj.js';

const songs = ['Lune', 'Soleil', 'Lune', 'Été', 'Jour', 'Nuit', 'Matin', 'Pluie'].map((artist, id) => ({
    id,
    artist,
    title: 'Titre ' + id,
    release_date: id < 2 ? '2005-01-01' : '1997-01-01',
    audio_url: '/audio/' + id,
    download_status: 'completed',
}));
const genres = { lune: ['indie rock'], soleil: ['hip hop'], été: ['jazz'], jour: ['house'] };
const signals = { liked: [0, 1], history: [{ id: 3 }, { id: 7 }], skipped: [6] };
const rows = djLibrary(songs, genres, signals);
const ids = (term) => djMatches(rows, term).map((r) => r.track.id);

test('Les demandes combinent styles, périodes, artistes et favoris', () => {
    assert.deepEqual(ids('Du rock des années 2000'), [0]);
    assert.deepEqual(ids('rap ou jazz'), [1, 3]);
    assert.deepEqual(ids('mes favoris'), [0, 1]);
    assert.deepEqual(ids('ETE'), [3]);
    assert.deepEqual(ids('découvertes rock'), [2]);
    assert.deepEqual(ids('musique pour une soirée'), [4]);
    assert.deepEqual(ids('polka'), []);
    assert.ok(djSuggestions(rows, 'roc').includes('indie rock'));
    for (const term of djSuggestions(rows, '')) assert.ok(ids(term).length, term);
});

test('Les favoris gagnent du poids et les titres passés en perdent', () => {
    assert.ok(rows[0].weight > rows[2].weight);
    assert.ok(rows[6].weight < rows[5].weight);
    assert.deepEqual(ids('Découvertes'), [2, 4, 5, 6]);
});

test('Un tour sans doublon, sans fichier absent ni répétition à la jonction', () => {
    const mix = djLibrary(
        [
            ...songs,
            songs[0],
            { ...songs[1], id: 21, audio_url: null },
            { ...songs[2], id: 22, download_status: 'failed' },
        ],
        {},
        signals
    );
    const order = djOrder(mix, 0, () => 0.5);
    assert.equal(order.length, songs.length);
    assert.notEqual(order[0].id, 0);
    assert.equal(new Set(order.map((t) => t.id)).size, songs.length);
    assert.ok(rows[order[2].id].fresh);
    assert.deepEqual(djOrder([]), []);
    assert.deepEqual(djOrder(rows.slice(0, 1), 0), [songs[0]]);
});
