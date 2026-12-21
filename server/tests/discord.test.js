const Discord = require('../services/discord.service');

const hook = 'https://discord.com/api/webhooks/123/secret';
const track = {
    spotify_id: 'spot1',
    title: 'Une chanson',
    artist: 'Artiste',
    album: 'Album',
    duration: 185500,
    cover_image_url: 'https://i.scdn.co/image/abc',
    source_url: 'https://example.org/private',
};
let url, request, discord;

beforeEach(() => {
    jest.useFakeTimers();
    url = hook;
    request = jest.fn(async () => new Response(null, { status: 204 }));
    discord = new Discord({ config: () => url, request });
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
});

test('activation à chaud, validation du domaine et retrait des annonces lors du changement de salon', async () => {
    url = '';
    discord.added(track);
    expect(discord.status()).toMatchObject({ enabled: false, pending: 0, lastError: null });
    for (url of [hook.replace('https:', 'http:'), hook.replace('.com', '.com.example.org'), 'secret']) {
        discord.added(track);
        expect(discord.status()).toMatchObject({ enabled: false, pending: 0, lastError: expect.any(String) });
        expect(JSON.stringify(discord.status())).not.toContain('secret');
    }
    url = hook;
    discord.added(track);
    expect(discord.status()).toMatchObject({ enabled: true, pending: 1, lastError: null });
    url = hook + '2';
    await jest.advanceTimersByTimeAsync(30000);
    expect(request).not.toHaveBeenCalled();
    expect(discord.status().pending).toBe(0);
});

test('une seule annonce par titre, sans mention, secret ou lien privé', async () => {
    url = hook + '?thread_id=456&wait=false';
    discord.added(track);
    discord.added(track);
    discord.added({ ...track, spotify_id: 'old', file_path: '/media/old.mp3' });
    discord.added({
        ...track,
        spotify_id: 'spot2',
        artist: '@everyone',
        cover_image_url: 'http://localhost/secret',
    });
    await jest.advanceTimersByTimeAsync(29999);
    expect(request).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(1);
    const [target, options] = request.mock.calls[0];
    expect(target).toBe(hook + '?wait=true&thread_id=456');
    expect(options).toMatchObject({ method: 'POST', redirect: 'error' });
    expect(options.body).not.toMatch(/secret|private|localhost/);
    const { embeds, allowed_mentions } = JSON.parse(options.body);
    expect(allowed_mentions).toEqual({ parse: [] });
    expect(embeds).toHaveLength(2);
    expect(embeds[0]).toMatchObject({
        title: track.title,
        description: '**Artiste**\nAlbum · 3:05',
        url: 'https://open.spotify.com/track/spot1',
        thumbnail: { url: track.cover_image_url },
    });
    expect(embeds[1]).not.toHaveProperty('thumbnail');
    expect(discord.status()).toMatchObject({ pending: 0, lastSentAt: expect.any(Date), lastError: null });
});

test('un arrêt normal expédie les groupes restants en respectant les limites des fiches', async () => {
    const long = '🌟 *'.repeat(200);
    for (let i = 0; i < 11; i++) {
        discord.added({ ...track, spotify_id: String(i), title: long, artist: long, album: long });
    }
    await discord.stop();
    const batches = request.mock.calls.map(([, options]) => JSON.parse(options.body).embeds);
    expect(batches.map((batch) => batch.length)).toEqual([10, 1]);
    for (const batch of batches) {
        expect(
            batch.reduce((n, card) => n + card.title.length + card.description.length, 0)
        ).toBeLessThanOrEqual(6000);
    }
});

test('un HTTP 429 reporte le groupe sans perdre les prochains ajouts', async () => {
    request.mockResolvedValueOnce(Response.json({ retry_after: 3 }, { status: 429 }));
    discord.added(track);
    await discord.flush();
    discord.added({ ...track, spotify_id: 'spot2' });
    await jest.advanceTimersByTimeAsync(2999);
    expect(request).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(JSON.parse(request.mock.calls[1][1].body).embeds).toHaveLength(2);
    expect(discord.status()).toMatchObject({ lastError: null, pending: 0 });
});

test('les erreurs temporaires sont réessayées trois fois au total sans exposer le webhook', async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 503 })).mockRejectedValue(new Error(hook));
    discord.added(track);
    await discord.flush();
    await jest.advanceTimersByTimeAsync(60000);
    expect(request).toHaveBeenCalledTimes(3);
    expect(discord.status()).toMatchObject({
        pending: 0,
        lastError: 'Discord inaccessible.',
        lastSentAt: null,
    });
});

test('un webhook supprimé ne provoque pas de répétition du même envoi', async () => {
    request.mockResolvedValueOnce(new Response('secret', { status: 404 }));
    discord.added(track);
    await jest.advanceTimersByTimeAsync(120000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(discord.status()).toMatchObject({ pending: 0, lastError: 'Discord HTTP 404' });
});
