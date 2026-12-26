const { coverColor } = require('./cover-color');
const fs = require('node:fs/promises');
const path = require('node:path');
const StorageService = require('./storage.service');
const AudioService = require('./audio/audio.service');

const ROOT = path.resolve(__dirname, '../media');
const MAX_COVER = 8388608;
const COVER_TIMEOUT = 20000;
const JPEG = Buffer.from('ffd8ff', 'hex');

class MediaService {
    constructor({
        root = process.env.MEDIA_DIR || ROOT,
        request = globalThis.fetch,
        limitGB,
        discord,
        ytdlp,
        audio = new AudioService({ request, ytdlp }),
    } = {}) {
        this.root = path.resolve(root);
        this.storage = new StorageService(this.root, { limitGB, discord });
        this.request = request;
        this.audio = audio;
    }

    async checkSpace() {
        await this.storage.check();
    }

    async hasAudio(relative) {
        if (!/^[a-zA-Z0-9]+\/[a-zA-Z0-9]+\.mp3$/.test(relative)) return false;
        try {
            const file = await fs.stat(path.join(this.root, relative));
            return file.isFile() && file.size > 0;
        } catch (error) {
            if (error.code === 'ENOENT') return false;
            throw error;
        }
    }

    async cover(album, target, signal) {
        const url = new URL(album.cover_image_url);
        if (url.origin !== 'https://i.scdn.co' || !url.pathname.startsWith('/image/'))
            throw new Error('URL de pochette non reconnue.');
        const response = await this.request(url, {
            redirect: 'error',
            signal: AbortSignal.any([signal, AbortSignal.timeout(COVER_TIMEOUT)]),
        });
        if (!response.ok || !response.body) throw new Error('Pochette HTTP ' + response.status);
        const bytes = [];
        let size = 0;
        for await (const chunk of response.body) {
            size += chunk.length;
            if (size > MAX_COVER) throw new Error('Pochette trop volumineuse.');
            bytes.push(chunk);
        }
        const image = Buffer.concat(bytes);
        if (!image.subarray(0, JPEG.length).equals(JPEG)) throw new Error('Pochette JPEG invalide.');
        await fs.writeFile(target, image);
    }

    async store(job, audio, signal, imported) {
        const album = audio ? job.album_spotify_id : job.spotify_id;
        if (![album, job.spotify_id].every((id) => typeof id === 'string' && /^[a-zA-Z0-9]+$/.test(id)))
            throw new Error('Identifiant Spotify invalide.');
        const filename = audio ? job.spotify_id + '.mp3' : 'cover.jpg';
        const relative = path.join(album, filename);
        const folder = path.join(this.root, album);
        await fs.mkdir(folder, { recursive: true });
        const dir = await fs.mkdtemp(path.join(folder, '.tmp-'));
        const temp = path.join(dir, filename);
        try {
            let source;
            if (imported) {
                await fs.writeFile(path.join(dir, 'source'), imported);
                await this.audio.encode(job, dir, temp, signal, null);
            } else {
                source = audio
                    ? await this.audio.download(job, dir, temp, signal)
                    : await this.cover(job, temp, signal);
            }
            const color = audio ? null : await coverColor(temp).catch(() => null);
            signal.throwIfAborted();
            await this.storage.publish(temp, path.join(this.root, relative), signal);
            return audio ? { relative, source } : { relative, source, color };
        } finally {
            await fs.rm(dir, { recursive: true, force: true });
        }
    }
}

module.exports = MediaService;
