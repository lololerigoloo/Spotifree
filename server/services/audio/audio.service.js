const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { existsSync } = require('node:fs');
const path = require('node:path');
const Audius = require('./audius.service');
const HearThis = require('./hearthis.service');
const { AUDIUS_ATTEMPT } = require('../download-policy');
const {
    simpleTitle,
    selectSong,
    selectSoundCloud,
    selectVideo,
    SECOND,
    TOLERANCE,
    EXACT_DURATION,
} = require('./track-matching');

const run = promisify(execFile);
const PYTHON = path.resolve(__dirname, '../../.venv/bin/python');
const MUSIC_SEARCH = path.join(__dirname, 'search_music.py');
const LOCAL_YTDLP = path.resolve(__dirname, '../../.venv/bin/yt-dlp');
const TIMEOUT = 90000;
const MAX_OUTPUT = 4194304;
const YT_OPTIONS = [
    '--ignore-config',
    '--no-cache-dir',
    '--js-runtimes',
    'node',
    '--no-progress',
    '--socket-timeout',
    '15',
    '--retries',
    '2',
];

class AudioService {
    constructor({
        request = globalThis.fetch,
        ytdlp = process.env.YTDLP_PATH || (existsSync(LOCAL_YTDLP) ? LOCAL_YTDLP : 'yt-dlp'),
    } = {}) {
        this.audius = new Audius(request);
        this.hearthis = new HearThis(request);
        this.ytdlp = ytdlp;
    }

    // On ne transmet ni jeton Spotify ni mot de passe PostgreSQL aux outils.
    async command(binary, args, cwd, signal) {
        try {
            const { stdout } = await run(binary, args, {
                cwd,
                signal,
                timeout: TIMEOUT,
                killSignal: 'SIGKILL',
                maxBuffer: MAX_OUTPUT,
                env: { PATH: process.env.PATH, HOME: cwd, LANG: 'C.UTF-8' },
            });
            return stdout;
        } catch (error) {
            const tool = path.basename(binary);
            if (error.code === 'ENOENT') throw new Error(tool + ' introuvable', { cause: error });
            if (/DRM protected/i.test(error.stderr))
                throw new Error('Source protégée par DRM.', { cause: error });
            if (/sign in|bot|HTTP Error 403/i.test(error.stderr))
                throw new Error('Accès à la source audio refusé.', { cause: error });
            throw new Error(tool + (error.killed ? ' : délai dépassé' : ' : échec de traitement'), {
                cause: error,
            });
        }
    }

    async youtube(track, dir, signal) {
        const artist = track.artist.split(', ')[0];
        const searches = [
            'ytsearch5:' + track.artist + ' ' + track.title,
            'ytsearch15:"' + artist + '" "' + track.title + '" audio',
            'ytsearch15:' + track.title + ' ' + artist + ' topic',
            'ytsearch15:' +
                artist +
                ' ' +
                (/^\p{Lu}+ \p{Lu}+$/u.test(track.title)
                    ? track.title.replace(' ', '')
                    : track.title + ' ' + track.album),
        ];
        const query = searches[track.attempts] || searches[0];
        let id;
        if (track.attempts > 0 && existsSync(PYTHON)) {
            const name = simpleTitle(track.title);
            const search = [
                null,
                artist + ' ' + name,
                name + ' ' + track.album,
                track.artist.replaceAll(', ', ' ') + ' ' + name,
            ][track.attempts];
            try {
                const args = [MUSIC_SEARCH, search];
                if (
                    track.attempts === searches.length - 1 &&
                    track.album &&
                    track.track_number &&
                    track.number_of_tracks > 1
                )
                    args.push(artist, track.album, String(track.track_number));
                const matches = await this.command(PYTHON, args, dir, signal);
                id = selectSong(track, JSON.parse(matches));
            } catch {
                signal.throwIfAborted();
                // La recherche vidéo reste disponible si le catalogue musical est indisponible.
            }
        }
        if (!id) {
            const results = await this.command(
                this.ytdlp,
                [...YT_OPTIONS, '--flat-playlist', '--dump-single-json', '--', query],
                dir,
                signal
            );
            id = selectVideo(track, JSON.parse(results).entries || []);
        }
        return id && 'https://www.youtube.com/watch?v=' + id;
    }

    async catalogAudio(track, dir, target, signal) {
        const errors = [];
        for (const [name, service] of [
            ['audius', this.audius],
            ['hearthis', this.hearthis],
        ]) {
            signal.throwIfAborted();
            try {
                const url = await service.download(track, path.join(dir, name), signal);
                if (!url) continue;
                await this.encode(track, dir, target, signal, url, name);
                return url;
            } catch (error) {
                signal.throwIfAborted();
                if (error.code === 'ENOSPC' || error.code === 'EACCES') throw error;
                errors.push(name === 'audius' ? 'Audius' : 'hearthis.at');
            }
        }
        const previous = track.last_error?.includes('DRM') ? 'Source protégée par DRM. ' : '';
        const message = errors.length
            ? 'Échec de la vérification sur ' + errors.join(' et ') + '.'
            : 'Aucune version disponible sur Audius ou hearthis.at.';
        throw new Error(previous + message);
    }

    async download(track, dir, target, signal) {
        if (track.attempts >= AUDIUS_ATTEMPT) return this.catalogAudio(track, dir, target, signal);
        const lastAttempt = track.attempts >= 3;
        try {
            const url = await this.youtube(track, dir, signal);
            if (url) return await this.fetchAudio(track, dir, target, signal, url, 'source');
        } catch (error) {
            signal.throwIfAborted();
            if (!lastAttempt) throw error;
        }
        if (lastAttempt) {
            const artist = track.artist.split(', ')[0];
            const results = await this.command(
                this.ytdlp,
                [
                    ...YT_OPTIONS,
                    '--flat-playlist',
                    '--dump-single-json',
                    '--',
                    'scsearch5:' + artist + ' ' + track.title,
                ],
                dir,
                signal
            );
            const url = selectSoundCloud(track, JSON.parse(results).entries || []);
            if (url) return this.fetchAudio(track, dir, target, signal, url, 'soundcloud');
        }
        throw new Error('Aucune correspondance audio fiable.');
    }

    async fetchAudio(track, dir, target, signal, url, filename) {
        await this.command(
            this.ytdlp,
            [
                ...YT_OPTIONS,
                '--no-playlist',
                '--max-filesize',
                '100M',
                '-f',
                'bestaudio/best',
                '-o',
                filename,
                '--',
                url,
            ],
            dir,
            signal
        );
        await this.encode(track, dir, target, signal, url, filename);
        return url;
    }

    async encode(track, dir, target, signal, url, filename = 'source') {
        const format = ['-protocol_whitelist', 'file'];
        if (!url) format.push('-f', 'mp3');
        const catalog = filename === 'audius' || filename === 'hearthis';
        if (catalog) format.push('-format_whitelist', 'mp3,wav,flac,ogg,mov,matroska,webm,aac');
        const duration = await this.command(
            'ffprobe',
            ['-v', 'error', ...format, '-show_entries', 'format=duration', '-of', 'csv=p=0', filename],
            dir,
            signal
        );
        const tolerance = catalog ? EXACT_DURATION : TOLERANCE;
        if (!Number(duration) || Math.abs(Number(duration) - track.duration / SECOND) > tolerance)
            throw new Error('Durée audio inattendue.');
        await this.command(
            'ffmpeg',
            [
                '-nostdin',
                '-y',
                '-v',
                'error',
                ...format,
                '-i',
                filename,
                '-vn',
                ...(url ? ['-codec:a', 'libmp3lame', '-q:a', '2'] : ['-codec:a', 'copy']),
                '-map_metadata',
                '-1',
                '-metadata',
                'title=' + track.title,
                '-metadata',
                'artist=' + track.artist,
                '-metadata',
                'album=' + track.album,
                '-metadata',
                'track=' + (track.track_number || ''),
                '-metadata',
                'comment=' + (url || 'Import local'),
                target,
            ],
            dir,
            signal
        );
    }
}

module.exports = AudioService;
