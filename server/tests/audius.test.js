const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const Audius = require('../services/audio/audius.service');
const Media = require('../services/media.service');

const job = {
    title: 'Été',
    artist: 'Groupe',
    album: 'Album',
    duration: 3000,
    attempts: 4,
    spotify_id: 'abc',
    album_spotify_id: 'xyz',
};
const song = {
    id: 'AbC2',
    title: 'Ete',
    user: { name: 'Groupe' },
    duration: 3,
    is_downloadable: true,
    access: { download: true },
    is_download_gated: false,
    permalink: '/groupe/ete',
};
const signal = new AbortController().signal;

test('Audius ignore les titres payants, privés, non téléchargeables ou de mauvaise version', () => {
    const invalid = [
        { is_downloadable: false },
        { access: { download: false } },
        { is_download_gated: true },
        { download_conditions: { purchase: {} } },
        { is_unlisted: true },
        { user: { name: 'Autre' } },
        { title: 'Été (live)' },
        { duration: 25 },
        { id: '../secret' },
    ].map((x) => ({ ...song, ...x }));
    expect(Audius.selectAudius(job, invalid)).toBeUndefined();
    expect(Audius.selectAudius(job, [...invalid, song])).toEqual(song);
});

test('un téléchargement Audius validé produit un MP3 local sans conserver le lien signé', async () => {
    const bytes = execFileSync('ffmpeg', [
        '-nostdin',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=3',
        '-f',
        'mp3',
        'pipe:1',
    ]);
    const request = jest
        .fn()
        .mockResolvedValueOnce(Response.json({ data: [song] }))
        .mockResolvedValueOnce(
            Response.redirect('https://example.org/tracks/cidstream/abc?signature=temporary', 302)
        )
        .mockResolvedValueOnce(new Response(bytes, { headers: { 'content-type': 'audio/mpeg' } }));
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'spotifree-audius-test-'));
    try {
        const media = new Media({ request, root });
        media.audio.youtube = jest.fn();
        const file = await media.store(job, true, signal);
        expect(media.audio.youtube).not.toHaveBeenCalled();
        expect(request.mock.calls[1][0]).toBe(
            'https://api.audius.co/v1/tracks/AbC2/download?app_name=Spotifree'
        );
        expect(file).toEqual({ relative: 'xyz/abc.mp3', source: 'https://audius.co/groupe/ete' });
        expect(await media.hasAudio(file.relative)).toBe(true);
    } finally {
        await fs.rm(root, { recursive: true, force: true });
    }
});

test('aucun flux de substitution si le téléchargement est désactivé ou le quota atteint', async () => {
    const request = jest
        .fn()
        .mockResolvedValueOnce(Response.json({ data: [{ ...song, is_downloadable: false }] }))
        .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '120' } }));
    const service = new Audius(request);
    await expect(service.download(job, 'unused', signal)).resolves.toBeNull();
    await expect(service.download(job, 'unused', signal)).rejects.toThrow('429');
    await expect(service.download(job, 'unused', signal)).rejects.toThrow('Quota');
    expect(request).toHaveBeenCalledTimes(2);
});

test('le serveur rejette une redirection hors du chemin de téléchargement Audius', async () => {
    const request = jest
        .fn()
        .mockResolvedValueOnce(Response.json({ data: [song] }))
        .mockResolvedValueOnce(Response.redirect('https://example.org/home', 302));
    await expect(new Audius(request).download(job, 'unused', signal)).rejects.toThrow('Redirection');
    expect(request).toHaveBeenCalledTimes(2);
});
