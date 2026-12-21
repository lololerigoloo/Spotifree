const { DiscoveryService, weights } = require('../services/discovery.service');
const fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path');
test('les favoris renforcent un artiste et les passages rapides réduisent son poids', () => {
    const rows = [
        { id: 1, artist: 'A', plays: 9 },
        { id: 2, artist: 'B', plays: 1 },
    ];
    const signals = { liked: [2], skipped: [2], recent: [2] };
    const options = { likeWeight: 4, avoidSkips: true };
    expect(weights(rows, signals, options).map((a) => a.weight)).toEqual([3, 2.5]);
    expect(weights(rows, signals, { ...options, avoidSkips: false })[1].weight).toBeGreaterThan(3);
});
test('les surprises excluent les genres choisis, les titres connus et les artistes écoutés', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'discovery-'));
    try {
        const file = path.join(root, 'prefs.json');
        const service = new DiscoveryService(file);
        expect(service.save('options', { ...service.options, surprise: 100 })).toBe(false);
        expect(
            service.save('options', { ...service.options, surprise: 100, similar: 0, genres: ['Jazz'] })
        ).toBe(true);
        const spotifyService = {
            searchGenre: jest.fn(async () =>
                ['A', 'B', 'C'].map((name, id) => ({ id: String(id), artists: [{ name }] }))
            ),
        };
        const musicService = {
            repository: { discoveryHistory: async () => [{ id: 1, spotify_id: '1', artist: 'A', plays: 2 }] },
            save: jest.fn(async (items) => ({ inserted: items.length })),
        };
        expect(await new DiscoveryService(file).discover({ musicService, spotifyService }, [], 10, 5)).toBe(
            1
        );
        expect(spotifyService.searchGenre.mock.calls.every(([genre]) => genre !== 'jazz')).toBe(true);
        expect(musicService.save.mock.calls[0][0][0].track.id).toBe('2');
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
