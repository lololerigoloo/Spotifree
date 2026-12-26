const { PGlite } = require('@electric-sql/pglite');
const GenreIndex = require('../services/genre-index');
const music = {
    getAllMusic: async () => [
        { artist: 'Été, Ami', audio_url: 'a' },
        { artist: 'Été', audio_url: 'b' },
        { artist: 'Absent', audio_url: null },
    ],
};
let db, index;
beforeAll(async () => {
    db = new PGlite();
    await db.exec(
        require('node:fs').readFileSync(require('node:path').join(__dirname, '../db/schema.sql'), 'utf8')
    );
}, 30000);
beforeEach(async () => {
    await db.exec('TRUNCATE artists CASCADE');
});
afterAll(async () => db.close());
afterEach(async () => {
    await index.stop();
});
test('Recherches partagées, genres positifs, cache persistant et titres absents ignorés', async () => {
    const request = jest
        .fn()
        .mockResolvedValueOnce(Response.json({ artists: [{ id: 'abc', name: 'Été' }] }))
        .mockResolvedValueOnce(
            Response.json({
                genres: [
                    { name: 'jazz', count: 2 },
                    { name: 'rock', count: -1 },
                ],
            })
        );
    index = new GenreIndex(db, request, async () => {});
    await Promise.all([index.snapshot(music), index.snapshot(music)]);
    await index.worker;
    expect(request).toHaveBeenCalledTimes(2);
    expect(new URL(request.mock.calls[0][0]).searchParams.get('query')).toBe('artist:"été"');
    await index.stop();
    index = new GenreIndex(db, request, async () => {});
    expect(await index.snapshot(music)).toEqual({ genres: { été: ['jazz'] }, pending: 0, paused: false });
    expect(request).toHaveBeenCalledTimes(2);
});
test('Un problème réseau suspend les appels et permet une nouvelle tentative', async () => {
    const request = jest.fn().mockResolvedValue(new Response(null, { status: 503 }));
    index = new GenreIndex(db, request, async () => {});
    await index.snapshot(music);
    await index.worker;
    expect(await index.snapshot(music)).toEqual({ genres: {}, pending: 1, paused: true });
    expect(request).toHaveBeenCalledTimes(2);
});

test('Les genres déjà identifiés par le crawler sont utilisables sans réseau', async () => {
    const request = jest.fn();
    index = new GenreIndex(db, request);
    await index.record('Été', ['rock']);
    await index.record('Été', ['jazz', 'rock']);
    expect(await index.snapshot(music)).toEqual({
        genres: { été: ['jazz', 'rock'] },
        pending: 0,
        paused: false,
    });
    expect(request).not.toHaveBeenCalled();
});

test('Le secours Apple vérifie le nom exact et ne demande que les artistes', async () => {
    const request = jest
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(
            Response.json({
                results: [
                    { artistName: 'Été indien', primaryGenreName: 'Rap' },
                    { artistName: 'Été', primaryGenreName: 'Rock' },
                ],
            })
        );
    index = new GenreIndex(db, request, async () => {});
    await index.snapshot(music);
    await index.worker;
    expect(new URL(request.mock.calls[1][0]).searchParams.get('entity')).toBe('musicArtist');
    expect((await index.snapshot(music)).genres).toEqual({ été: ['rock'] });
});

test('Spotify est prioritaire si la base connaît déjà son identifiant', async () => {
    await db.query("INSERT INTO artists(name,artist_key,spotify_id) VALUES('Été','été','abc')");
    const spotify = { artistGenres: jest.fn(async () => ['jazz']) };
    const request = jest.fn();
    index = new GenreIndex(db, request, async () => {}, spotify);
    await index.snapshot(music);
    await index.worker;
    expect(spotify.artistGenres).toHaveBeenCalledWith('abc');
    expect(request).not.toHaveBeenCalled();
    expect((await index.snapshot(music)).genres).toEqual({ été: ['jazz'] });
});
