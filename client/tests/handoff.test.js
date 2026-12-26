import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreQueue } from '../src/services/handoff.js';
const tracks = [1, 2, 3].map((id) => ({ id, duration: 120000 }));
const state = {
    queue: [3, 8, 2, 1],
    index: 2,
    original: [1, 2, 3, 8],
    shuffle: true,
    repeat: 2,
    dj: null,
    position: 50.25,
    playing: false,
};
const saved = { state, saved_at: new Date(10000).toISOString() };
test('Une pause conserve la position et les deux ordres malgré un titre absent', () => {
    const result = restoreQueue(saved, tracks, 13000);
    assert.deepEqual(
        result.queue.map((t) => t.id),
        [3, 2, 1]
    );
    assert.equal(result.index, 1);
    assert.equal(result.position, 50.25);
    assert.deepEqual(result.original, tracks);
    assert.equal(result.repeat, 2);
    assert.equal(result.shuffle, true);
    assert.equal(restoreQueue(saved, [tracks[0]]), null);
});
test('La reprise active compense uniquement les sauvegardes récentes', () => {
    const active = { ...saved, state: { ...state, playing: true, dj: 'Jazz' } };
    assert.equal(restoreQueue(active, tracks, 13000).position, 53.25);
    assert.equal(restoreQueue(active, tracks, 90000).position, 50.25);
    assert.equal(restoreQueue(active, tracks, 13000).dj, 'Jazz');
});
