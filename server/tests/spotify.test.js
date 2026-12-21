const Spotify = require('../services/spotify.service');

const items = [{ track: { id: 'track1' }, played_at: '2026-01-01T10:00:00.012Z' }];

test('Spotify renouvelle le jeton une fois, comprend 204 et respecte Retry-After', async () => {
    const fetch = jest
        .fn()
        .mockResolvedValueOnce(new Response('', { status: 401 }))
        .mockResolvedValueOnce(Response.json({ access_token: 'new' }))
        .mockResolvedValueOnce(Response.json({ items }))
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '123' } }));
    const spotify = new Spotify(
        { CLIENT_ID: 'id', CLIENT_SECRET: 'secret', SPOTIFY_REFRESH_TOKEN: 'r', SPOTIFY_ACCESS_TOKEN: 'old' },
        fetch
    );
    expect(await spotify.getRecentlyPlayed()).toEqual(items);
    expect(fetch.mock.calls[2][1].headers.Authorization).toBe('Bearer new');
    expect(await spotify.isPlaying()).toBe(false);
    await expect(spotify.isPlaying()).rejects.toThrow('Quota');
    await expect(spotify.getRecentlyPlayed()).rejects.toThrow('Quota');
    expect(fetch).toHaveBeenCalledTimes(5);
});

test('un 401 de permission ne provoque pas une boucle de renouvellement', async () => {
    const fetch = jest.fn(async () =>
        Response.json({ error: { message: 'Permissions missing' } }, { status: 401 })
    );
    const spotify = new Spotify({ SPOTIFY_ACCESS_TOKEN: 'old' }, fetch);
    await expect(spotify.isPlaying()).rejects.toThrow('/login');
    expect(fetch).toHaveBeenCalledTimes(1);
});
