const matching = require('../services/audio/track-matching');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const Media = require('../services/media.service');
const HearThis = require('../services/audio/hearthis.service');

const track = {
    title: 'Chanson',
    artist: 'Groupe',
    duration: 120000,
    attempts: 5,
    spotify_id: 'abc',
    album_spotify_id: 'album',
};
const song = {
    title: 'Groupe - Chanson',
    user: { username: 'Groupe' },
    duration: '120',
    downloadable: '1',
    private: '0',
    fan_exclusive_download: 0,
    selling: 0,
    is_live: false,
    permalink_url: 'https://hearthis.at/groupe/chanson/',
    download_url: 'https://hearthis.app/groupe/chanson/download/',
};
const signal = new AbortController().signal;

test('hearthis.at accepte seulement la bonne version publique téléchargeable', () => {
    expect(HearThis.selectHearThis(track, [song])).toBe(song);
    for (const diff of [
        { private: '1' },
        { downloadable: '0' },
        { fan_exclusive_download: 1 },
        { selling: 1 },
        { is_live: true },
        { title: 'Chanson (sped up)' },
        { duration: '123' },
        { user: { username: 'Fan' } },
        { download_url: 'https://example.org/download/' },
        { download_url: 'https://hearthis.app/groupe/autre/download/' },
        { download_url: '' },
    ]) {
        expect(HearThis.selectHearThis(track, [{ ...song, ...diff }])).toBeUndefined();
    }
});

test('en cas de recherche Audius vide, le téléchargement hearthis.at suit les redirections du site', async () => {
    const request = jest
        .fn()
        .mockResolvedValueOnce(Response.json({ data: [] }))
        .mockResolvedValueOnce(Response.json([song]))
        .mockResolvedValueOnce(Response.redirect(song.permalink_url + 'download/', 301))
        .mockResolvedValueOnce(
            Response.redirect('https://stream72.hearthis.at/index.php?temporary=true', 302)
        )
        .mockResolvedValueOnce(new Response('bytes', { headers: { 'content-type': 'audio/mpeg' } }));
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'spotifree-ht-'));
    try {
        const media = new Media({ root, request });
        media.audio.encode = jest.fn(async (t, dir, out, s, url, name) =>
            fs.copyFile(path.join(dir, name), out)
        );
        const file = await media.store(track, true, signal);
        expect(file.source).toBe(song.permalink_url);
        expect(await fs.readFile(path.join(root, file.relative), 'utf8')).toBe('bytes');
        expect(request.mock.calls.map(([url]) => new URL(url).hostname)).toEqual([
            'api.audius.co',
            'api-v2.hearthis.at',
            'hearthis.app',
            'hearthis.at',
            'stream72.hearthis.at',
        ]);
    } finally {
        await fs.rm(root, { recursive: true, force: true });
    }
});

test('pas de seconde recherche si Audius réussit ou si le téléchargement est annulé', async () => {
    const media = new Media();
    media.audio.audius.download = jest.fn().mockResolvedValue('https://audius.co/groupe/chanson');
    media.audio.hearthis.download = jest.fn();
    media.audio.encode = jest.fn();
    await expect(media.audio.download(track, 'dir', 'target', signal)).resolves.toContain('audius.co');
    await expect(media.audio.download(track, 'dir', 'target', AbortSignal.abort())).rejects.toThrow();
    expect(media.audio.hearthis.download).not.toHaveBeenCalled();
});

test('une erreur Audius déclenche le second catalogue et les liens externes sont refusés', async () => {
    const request = jest
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(Response.json([song]))
        .mockResolvedValueOnce(Response.redirect('https://example.org/index.php', 302));
    const media = new Media({ request });
    await expect(media.audio.download(track, 'dir', 'target', signal)).rejects.toThrow(
        'Audius et hearthis.at'
    );
    expect(request).toHaveBeenCalledTimes(3);
});

test('une absence sur les deux services conserve la raison DRM', async () => {
    const request = jest
        .fn()
        .mockResolvedValueOnce(Response.json({ data: [] }))
        .mockResolvedValueOnce(Response.json({ success: false, message: 'No results found' }));
    const media = new Media({ request });
    await expect(
        media.audio.download({ ...track, last_error: 'Source protégée par DRM.' }, 'dir', 'target', signal)
    ).rejects.toThrow(/DRM.*Audius.*hearthis/);
});

test('un espace différent est toléré avec crédit exact et durée proche, sans confondre les variantes', () => {
    const input = { title: 'CRUSH TEKK', artist: 'silver seraph', duration: 76291 };
    const video = { title: 'silver seraph - CRUSHTEKK', duration: 77, id: 'abcdefghijk' };
    expect(matching.selectVideo(input, [video])).toBe(video.id);
    expect(
        matching.selectVideo(input, [
            { ...video, duration: 80 },
            { ...video, title: video.title + ' (speed up)' },
            { ...video, title: 'Artiste - CRUSHTEKK' },
        ])
    ).toBeUndefined();
});
