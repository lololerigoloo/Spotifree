const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const express = require('express');
const request = require('supertest');
const { PGlite } = require('@electric-sql/pglite');
const Music = require('../services/music.service');
const Media = require('../services/media.service');
const Downloads = require('../services/download.service');
const Discord = require('../services/discord.service');
const Crawler = require('../services/crawler.service');
const library = require('../routes/library.router');

jest.setTimeout(30000);
let db, pool, music, media, app, root;
const announcements = jest.fn(async () => new Response(null, { status: 204 }));
const discord = new Discord({
    config: () => 'https://discord.com/api/webhooks/123/test',
    request: announcements,
});
const artist = { name: 'Artiste', id: 'art1' };
const album = {
    id: 'album1',
    name: 'Album',
    artists: [artist],
    total_tracks: 12,
    images: [{ url: 'https://i.scdn.co/image/example' }],
    release_date: '2026',
};
const track = {
    id: 'track1',
    name: 'Chanson',
    artists: [artist],
    album,
    duration_ms: 120000,
    track_number: 1,
};
const items = [1, 2].map((day) => ({ track, played_at: '2026-01-0' + day + 'T10:00:00.012Z' }));
const jpg = Buffer.from('ffd8ff00ffd9', 'hex');
const fakeAudio = Buffer.from('ID3abcdefg');

beforeAll(async () => {
    db = new PGlite();
    const schema = await fs.readFile(path.resolve(__dirname, '../db/schema.sql'), 'utf8');
    await db.exec(schema);
    await db.exec(schema);
    pool = {
        connect: async () => pool,
        release: () => {},
        query: async (sql, params) => {
            const result = await db.query(sql, params);
            return { ...result, rowCount: result.affectedRows };
        },
    };
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'spotifree-'));
    media = new Media({ root, request: async () => new Response(jpg) });
    music = new Music(pool, media, discord);
    media.audio.download = jest.fn(async (job, dir, target) => {
        await fs.writeFile(target, fakeAudio);
        return 'https://example.org/track';
    });
    app = express().use(library(music, media));
});

beforeEach(async () => {
    await db.exec('TRUNCATE music_artists, artists, listening_history, music, album RESTART IDENTITY');
    jest.clearAllMocks();
});
afterAll(async () => {
    await discord.stop();
    await db?.close();
    if (root) await fs.rm(root, { recursive: true, force: true });
});

test('deux écoutes, un MP3, une pochette, même après resynchronisation', async () => {
    expect(await music.save([...items, ...items, { track: null }])).toEqual({ inserted: 1, plays: 2 });
    expect(await music.save(items)).toEqual({ inserted: 0, plays: 0 });
    const downloads = new Downloads(pool, media, discord);
    await downloads.start();
    await discord.flush();
    expect(announcements).toHaveBeenCalledTimes(1);
    const cards = JSON.parse(announcements.mock.calls[0][1].body).embeds;
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ title: 'Chanson', thumbnail: { url: album.images[0].url } });
    await downloads.start();
    await discord.flush();
    expect(announcements).toHaveBeenCalledTimes(1);
    expect(downloads.lastError).toBeNull();
    expect(media.audio.download).toHaveBeenCalledTimes(1);
    const tracks = (await request(app).get('/tracks').expect(200)).body;
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
        download_status: 'completed',
        audio_url: '/tracks/1/audio',
        cover_url: '/albums/1/cover',
        duration: 120000,
        album: 'Album',
    });
    expect(tracks[0]).not.toHaveProperty('file_path');
    const history = (await request(app).get('/history?limit=1').expect(200)).body;
    expect(history).toHaveLength(1);
    expect(history[0].played_at).toBe(items[1].played_at);
    const audio = await request(app).get(tracks[0].audio_url).set('Range', 'bytes=0-2').expect(206);
    expect(audio.headers['content-range']).toBe('bytes 0-2/10');
    expect(audio.body).toEqual(fakeAudio.subarray(0, 3));
    expect((await request(app).get(tracks[0].cover_url).expect(200)).body).toEqual(jpg);
    await request(app).get('/tracks/2/audio').expect(404);
    await request(app).get('/tracks?limit=-1').expect(400);
    await db.exec("UPDATE music SET file_path = '../.env'");
    await request(app).get('/tracks/1/audio').expect(404);
});

test('les découvertes attendent la pause et ne créent aucune écoute', async () => {
    await music.save([{ track }], true);
    const downloads = new Downloads(pool, media);
    await downloads.start();
    expect(media.audio.download).not.toHaveBeenCalled();
    expect(await music.backlog()).toBe(1);
    expect(await music.getAllMusic(10, 0, true)).toHaveLength(0);
    downloads.setIdle(true);
    await downloads.start();
    expect(media.audio.download).toHaveBeenCalledTimes(1);
    await music.save(items);
    expect((await music.getAllMusic())[0].discovery).toBe(false);
    expect(await music.getAllMusic(10, 0, true)).toHaveLength(2);
});

test('un échec temporaire attend puis reprend sans retélécharger la pochette', async () => {
    await music.save(items);
    const downloads = new Downloads(pool, media, discord);
    media.audio.download.mockRejectedValueOnce(new Error('indisponible'));
    await downloads.start();
    expect(discord.status().pending).toBe(0);
    expect((await music.getAllMusic())[0]).toMatchObject({
        download_status: 'failed',
        last_error: 'indisponible',
        audio_url: null,
        cover_url: '/albums/1/cover',
    });
    await downloads.start();
    expect(media.audio.download).toHaveBeenCalledTimes(1);
    await db.exec("UPDATE music SET next_attempt=now()-interval '1 minute'");
    await downloads.start();
    expect(media.audio.download).toHaveBeenCalledTimes(2);
    await discord.flush();
    expect(announcements).toHaveBeenCalledTimes(1);
    expect((await music.getAllMusic())[0].download_status).toBe('completed');
});

test('le crawler ne cherche que pendant une pause confirmée et traite une écoute à chaque date', async () => {
    const spotify = {
        getRecentlyPlayed: async () => items,
        isPlaying: jest
            .fn()
            .mockResolvedValueOnce(true)
            .mockResolvedValueOnce(false)
            .mockRejectedValueOnce(new Error('permissions')),
        searchArtist: jest.fn(async () => [{ ...track, id: 'track2' }, track]),
    };
    const downloads = { setIdle: jest.fn(), start: jest.fn(), status: () => ({}) };
    const crawler = new Crawler(spotify, music, downloads);
    const sync = crawler.crawl();
    expect(() => crawler.crawl()).toThrow('Crawler déjà en cours');
    expect((await sync).plays).toBe(2);
    expect(spotify.searchArtist).not.toHaveBeenCalled();
    expect((await crawler.crawl()).discoveries).toBe(1);
    expect(await music.getAllMusic()).toHaveLength(2);
    expect(await music.getAllMusic(10, 0, true)).toHaveLength(2);
    spotify.searchArtist.mockClear();
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await crawler.crawl();
    spy.mockRestore();
    expect(spotify.searchArtist).not.toHaveBeenCalled();
    expect(downloads.setIdle).toHaveBeenLastCalledWith(false);
    expect(crawler.getStatus()).toMatchObject({ playing: null, lastError: 'permissions', interval: 300000 });
});

test('démarrage immédiat, cycles de cinq minutes et arrêt du minuteur', async () => {
    jest.useFakeTimers();
    try {
        const spotify = { getRecentlyPlayed: jest.fn(async () => []), isPlaying: async () => true };
        const downloads = { start: jest.fn(), stop: jest.fn(), setIdle: jest.fn() };
        const crawler = new Crawler(spotify, music, downloads);
        crawler.start();
        crawler.start();
        await jest.advanceTimersByTimeAsync(299999);
        expect(spotify.getRecentlyPlayed).toHaveBeenCalledTimes(1);
        await jest.advanceTimersByTimeAsync(1);
        expect(spotify.getRecentlyPlayed).toHaveBeenCalledTimes(2);
        await crawler.stop();
        await jest.advanceTimersByTimeAsync(300000);
        expect(spotify.getRecentlyPlayed).toHaveBeenCalledTimes(2);
        expect(downloads.stop).toHaveBeenCalledTimes(1);
    } finally {
        jest.useRealTimers();
    }
});

test('une réservation expirée est récupérée sans toucher à une réservation active', async () => {
    await music.save([...items, { ...items[0], track: { ...track, id: 'track2' } }]);
    await db.exec(`UPDATE music SET download_status='downloading',
        next_attempt=CASE WHEN spotify_id='track1' THEN now()-interval '1 minute'
                          ELSE now()+interval '1 minute' END`);
    const downloads = new Downloads(pool, media);
    await downloads.start();
    expect(media.audio.download).toHaveBeenCalledTimes(1);
    expect(media.audio.download.mock.calls[0][0].spotify_id).toBe('track1');
});

test('aucune découverte ne part lorsque la dernière confirmation de pause a expiré', async () => {
    await music.save([{ track }], true);
    const downloads = new Downloads(pool, media);
    downloads.setIdle(true);
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 300001);
    try {
        await downloads.start();
        expect(media.audio.download).not.toHaveBeenCalled();
    } finally {
        now.mockRestore();
    }
});

test('les pochettes sont limitées au CDN Spotify et les identifiants restent dans le dossier média', async () => {
    const signal = new AbortController().signal;
    const fake = new Media({ root, request: jest.fn() });
    await expect(
        fake.store({ spotify_id: 'a', cover_image_url: 'https://example.org/image/x' }, false, signal)
    ).rejects.toThrow('URL de pochette');
    await expect(fake.store({ spotify_id: '../etc' }, false, signal)).rejects.toThrow('Identifiant');
    expect(fake.request).not.toHaveBeenCalled();
});

test('un album en échec ne laisse aucune écoute partielle', async () => {
    const invalid = { ...track, id: 'bad', album: { ...album, id: 'bad', release_date: '2026-99-99' } };
    await expect(music.save([...items, { ...items[0], track: invalid }])).rejects.toThrow();
    expect(await music.getAllMusic()).toHaveLength(0);
    expect(await music.getAllMusic(10, 0, true)).toHaveLength(0);
});

test('import d’un MP3, vérification du format et de la durée, protection contre le remplacement', async () => {
    const { execFileSync } = require('node:child_process');
    const mp3 = execFileSync('ffmpeg', [
        '-nostdin',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=2',
        '-f',
        'mp3',
        'pipe:1',
    ]);
    await music.save(items);
    const upload = (bytes) =>
        request(app).post('/tracks/1/import').set('Content-Type', 'audio/mpeg').send(bytes);
    await upload(fakeAudio).expect(400);
    await upload(mp3).expect(400);
    expect(discord.status().pending).toBe(0);
    expect((await music.getAllMusic())[0].download_status).toBe('pending');
    await db.exec('UPDATE music SET duration = 2000');
    await upload(mp3).expect(204);
    await discord.flush();
    expect(announcements).toHaveBeenCalledTimes(1);
    await request(app).get('/tracks/1/audio').set('Range', 'bytes=0-2').expect(206);
    await upload(mp3).expect(409);
    await request(app).post('/tracks/1/retry').expect(409);
    await fs.unlink(path.join(root, 'album1', 'track1.mp3'));
    expect((await music.getAllMusic())[0]).toMatchObject({ audio_url: null, download_status: 'failed' });
    await request(app).post('/tracks/1/retry').expect(204);
    await request(app).post('/tracks/1/retry').expect(409);
    expect((await music.getAllMusic())[0].download_status).toBe('pending');
    await upload(mp3).expect(204);
    await discord.flush();
    expect(announcements).toHaveBeenCalledTimes(1);
});

test('la relance manuelle débloque une erreur définitive sans écraser un transfert actif', async () => {
    await music.save(items);
    await db.exec("UPDATE music SET download_status='failed', attempts=4, next_attempt=NULL");
    await request(app).post('/tracks/1/retry').expect(204);
    expect((await db.query('SELECT attempts, download_status FROM music')).rows[0]).toMatchObject({
        attempts: 1,
        download_status: 'pending',
    });
    await db.exec("UPDATE music SET download_status='downloading'");
    await request(app).post('/tracks/1/retry').expect(409);
    await request(app).post('/tracks/1/import').set('Content-Type', 'audio/mpeg').send(fakeAudio).expect(409);
});

test('la dernière tentative peut utiliser SoundCloud si YouTube ne répond plus', async () => {
    const source = 'https://soundcloud.com/label/chanson';
    const AudioService = require('../services/audio/audio.service');
    const isolated = new AudioService();
    isolated.youtube = jest.fn().mockRejectedValue(new Error('indisponible'));
    isolated.command = jest
        .fn()
        .mockResolvedValueOnce(
            JSON.stringify({
                entries: [{ title: 'Chanson', artists: ['Artiste'], duration: 120, webpage_url: source }],
            })
        )
        .mockResolvedValueOnce('')
        .mockResolvedValueOnce('120')
        .mockResolvedValueOnce('');
    const job = { artist: 'Artiste', title: 'Chanson', duration: 120000, album: 'Album', attempts: 3 };
    const signal = new AbortController().signal;
    await expect(isolated.download(job, root, 'output.mp3', signal)).resolves.toBe(source);
    expect(isolated.command.mock.calls[1][1]).toContain(source);
    expect(isolated.command.mock.calls[2][1].at(-1)).toBe('soundcloud');
    await expect(isolated.download({ ...job, attempts: 1 }, root, 'output.mp3', signal)).rejects.toThrow(
        'indisponible'
    );
});

test('après quatre échecs, Audius est consulté puis revérifié une semaine plus tard sans bloquer les découvertes', async () => {
    await music.save([{ track }], true);
    await db.exec('UPDATE music SET attempts=3');
    media.audio.download
        .mockRejectedValueOnce(new Error('Source protégée par DRM.'))
        .mockRejectedValueOnce(new Error('Absent sur Audius'));
    const downloads = new Downloads(pool, media);
    downloads.setIdle(true);
    await downloads.start();
    expect(media.audio.download.mock.calls.map(([job]) => job.attempts)).toEqual([3, 4]);
    const [song] = await music.getAllMusic();
    expect(song.download_status).toBe('failed');
    expect(new Date(song.next_attempt).getTime() - Date.now()).toBeGreaterThan(6.99 * 86400000);
    expect(await music.backlog()).toBe(0);
    await downloads.start();
    expect(media.audio.download).toHaveBeenCalledTimes(2);
    await db.exec("UPDATE music SET next_attempt=now()-interval '1 minute'");
    await downloads.start();
    expect(media.audio.download.mock.calls[2][0].attempts).toBe(5);
    expect((await music.getAllMusic())[0]).toMatchObject({
        download_status: 'completed',
        next_attempt: null,
    });
});

test('le quota suspend les téléchargements sans épuiser les essais et protège aussi les imports', async () => {
    const folder = path.join(root, 'quota');
    const files = new Media({ root: folder, limitGB: 10 / 1e9, request: async () => new Response(jpg) });
    files.audio.download = jest.fn(async (_job, _dir, target) => fs.writeFile(target, Buffer.alloc(11)));
    const service = new Music(pool, files);
    const downloads = new Downloads(pool, files);
    const api = express().use(library(service, files, downloads));
    await service.save(items);
    await db.exec('UPDATE album SET cover_next_attempt=NULL');
    await downloads.start();
    expect(files.audio.download).toHaveBeenCalledTimes(1);
    expect((await db.query('SELECT attempts, download_status FROM music')).rows[0]).toMatchObject({
        attempts: 0,
        download_status: 'pending',
    });
    await downloads.start();
    expect(files.audio.download).toHaveBeenCalledTimes(1);
    await request(api).post('/tracks/1/import').set('Content-Type', 'audio/mpeg').send(fakeAudio).expect(507);
    await request(api).post('/tracks/1/retry').expect(507);
    const spotify = {
        getRecentlyPlayed: async () => items,
        isPlaying: async () => false,
        searchArtist: jest.fn(),
    };
    const crawler = new Crawler(spotify, service, downloads);
    expect((await crawler.getStatusWithStorage()).storage.paused).toBe(true);
    await crawler.crawl();
    await downloads.stop();
    expect(spotify.searchArtist).not.toHaveBeenCalled();
    expect(await service.getAllMusic(10, 0, true)).toHaveLength(2);
});

test('un ajout manuel Spotify ne crée ni écoute ni doublon et respecte la limite', async () => {
    const Router = require('../routes/crawler.router');
    const id = '1234567890123456789012';
    const spotify = {
        getTrack: jest.fn(async () => ({ ...track, id })),
        searchTracks: jest.fn(async () => [{ spotify_id: id }]),
    };
    const downloads = { start: jest.fn() };
    const crawler = new Crawler(spotify, music, downloads);
    const api = express().use(new Router(crawler).router);
    await request(api)
        .get('/search?q=test')
        .expect(200, [{ spotify_id: id }]);
    await request(api).post('/download/invalid').expect(400);
    await request(api)
        .post('/download/' + id)
        .expect(200, { queued: true });
    expect(downloads.start).toHaveBeenCalledTimes(1);
    expect(await music.getAllMusic(10, 0, true)).toHaveLength(0);
    await db.exec("UPDATE music SET download_status='completed'");
    await request(api)
        .post('/download/' + id)
        .expect(200, { queued: false });
    expect(await music.getAllMusic()).toHaveLength(1);
    jest.spyOn(media.storage, 'inspect').mockResolvedValueOnce({ paused: true });
    await request(api)
        .post('/download/' + id)
        .expect(507);
    jest.restoreAllMocks();
});
