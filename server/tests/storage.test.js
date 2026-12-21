const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const Storage = require('../services/storage.service');
const Media = require('../services/media.service');
const Discord = require('../services/discord.service');

const signal = new AbortController().signal;
const limitGB = 100 / 1e9;
let root;
beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'spotifree-quota-'));
    await fs.mkdir(path.join(root, 'album'));
});
afterEach(() => fs.rm(root, { recursive: true, force: true }));

function write(file, bytes) {
    return fs.writeFile(path.join(root, file), Buffer.alloc(bytes));
}

test('la limite en Go décimaux doit être strictement positive', () => {
    expect(new Storage(root, { limitGB: '100' }).limitBytes).toBe(100000000000);
    for (const value of ['0', 'abc', '-1', 'Infinity', '']) {
        expect(() => new Storage(root, { limitGB: value })).toThrow('STORAGE_LIMIT_GB');
    }
});

test('les MP3 et les pochettes existants comptent, les conversions temporaires sont exclues', async () => {
    const storage = new Storage(root, { limitGB });
    await write('album/titre.mp3', 89);
    await write('album/cover.jpg', 11);
    await fs.mkdir(path.join(root, 'album/.tmp-test'));
    await write('album/.tmp-test/temporary.mp3', 10);
    await expect(storage.inspect()).resolves.toMatchObject({
        usedBytes: 100,
        limitBytes: 100,
        warning: true,
        paused: true,
    });
    await expect(storage.check()).rejects.toMatchObject({ status: 507 });
    await fs.unlink(path.join(root, 'album/titre.mp3'));
    await expect(storage.inspect(true)).resolves.toMatchObject({
        usedBytes: 11,
        warning: false,
        paused: false,
    });
});

test('deux publications simultanées respectent ensemble le plafond et nettoient les fichiers temporaires', async () => {
    const media = new Media({ root, limitGB });
    media.audio.download = async (_job, _dir, target) => fs.writeFile(target, Buffer.alloc(55));
    const results = await Promise.allSettled(
        ['t1', 't2'].map((spotify_id) => media.store({ spotify_id, album_spotify_id: 'album' }, true, signal))
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected').reason).toMatchObject({ status: 507 });
    expect(await fs.readdir(path.join(root, 'album'))).toHaveLength(1);
    await expect(media.storage.inspect(true)).resolves.toMatchObject({ usedBytes: 55, paused: true });
});

test('un remplacement ne compte que la différence, un refus conserve la version précédente', async () => {
    const storage = new Storage(root, { limitGB });
    const file = path.join(root, 'album/titre.mp3');
    const tmp = path.join(root, 'tmp');
    await write('album/titre.mp3', 70);
    await write('tmp', 79);
    await storage.publish(tmp, file, signal);
    expect((await storage.inspect()).usedBytes).toBe(79);
    await write('tmp', 101);
    await expect(storage.publish(tmp, file, signal)).rejects.toMatchObject({ status: 507 });
    expect((await fs.stat(file)).size).toBe(79);
});

test('alerte à 80 % une seule fois même après redémarrage, puis réarmement sous le seuil', async () => {
    const request = jest.fn(async () => new Response(null, { status: 204 }));
    const discord = new Discord({ config: () => 'https://discord.com/api/webhooks/123/test', request });
    const storage = new Storage(root, { limitGB, discord });
    const file = path.join(root, 'album/titre.mp3');
    await write('album/titre.mp3', 79);
    await storage.inspect();
    expect(request).not.toHaveBeenCalled();
    await write('tmp', 80);
    await storage.publish(path.join(root, 'tmp'), file, signal);
    await discord.flush();
    await storage.inspect(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1].body).toContain('80 %');
    const next = new Storage(root, { limitGB, discord });
    await next.inspect();
    expect(request).toHaveBeenCalledTimes(1);
    await fs.unlink(file);
    await next.inspect(true);
    await write('album/titre.mp3', 81);
    await next.inspect(true);
    await discord.stop();
    await next.inspect();
    expect(request).toHaveBeenCalledTimes(2);
});

test('un échec Discord ne marque pas l’alerte comme livrée et ne bloque pas le stockage', async () => {
    const discord = { warnStorage: jest.fn().mockResolvedValueOnce(false).mockResolvedValue(true) };
    const storage = new Storage(root, { limitGB, discord });
    await write('album/titre.mp3', 82);
    await storage.check();
    await storage.inspect(true);
    await storage.inspect(true);
    expect(discord.warnStorage).toHaveBeenCalledTimes(2);
});
