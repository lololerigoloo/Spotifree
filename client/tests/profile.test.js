import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChange } from '../src/utils/profile.js';
test('Deux imports conservent les playlists et les écoutes sans doublon', () => {
    const base = { playlists: [], imports: [], skipped: [], recent: [] };
    const a = {
        type: 'import',
        id: 'a',
        playlists: [{ id: 'p', name: 'Mix', ids: [1] }],
        recent: [{ id: 1, date: '2026-01-01' }],
        skipped: [4],
    };
    const b = {
        ...a,
        id: 'b',
        playlists: [
            { id: 'p', name: 'Mix', ids: [2] },
            { id: 'q', name: 'Jazz', ids: [3] },
        ],
        recent: [...a.recent, { id: 1, date: '2026-02-01' }],
    };
    const merged = [a, b, a].reduce(applyChange, base);
    assert.deepEqual(
        merged.playlists.map((p) => p.ids),
        [[1, 2], [3]]
    );
    assert.equal(merged.recent.length, 2);
    assert.equal(merged.recent[0].date, '2026-02-01');
    const deleted = applyChange(merged, { type: 'delete', id: 'p' });
    assert.equal(applyChange(deleted, a).playlists.length, 1);
});
