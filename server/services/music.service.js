const MusicRepository = require('../repositories/music.repository');
const IMPORT_TIMEOUT = 60000;

function validTrack(track) {
    return (
        track &&
        !track.is_local &&
        (!track.type || track.type === 'track') &&
        track.id &&
        track.name &&
        track.artists?.length &&
        track.album?.id &&
        track.album.name &&
        track.album.artists?.length &&
        Number.isInteger(track.album.total_tracks)
    );
}

class MusicService {
    constructor(pool, media, discord) {
        this.repository = new MusicRepository(pool);
        this.media = media;
        this.discord = discord;
    }

    // Une transaction par lot, sans aller-retour réseau par chanson.
    async save(items, discovery = false) {
        const tracks = new Map();
        const albums = new Map();
        const plays = [];
        for (const { track, played_at } of items) {
            if (!validTrack(track)) continue;
            if (!discovery) {
                if (!played_at || !Number.isFinite(Date.parse(played_at))) continue;
                plays.push({ spotify_id: track.id, played_at });
            }
            tracks.set(track.id, track);
            albums.set(track.album.id, track.album);
        }
        if (!tracks.size) return { inserted: 0, plays: 0 };
        return this.repository.saveBatch(tracks, albums, plays, discovery);
    }

    async requestTrack(track) {
        if (!validTrack(track)) throw new Error('Titre indisponible');
        await this.repository.saveBatch(
            new Map([[track.id, track]]),
            new Map([[track.album.id, track.album]]),
            [],
            false
        );
        return this.repository.requestTrack(track.id);
    }

    async getAllMusic(limit = null, offset = 0, history = false) {
        const rows = await this.repository.list(limit, offset, history);
        const files = new Map();
        return Promise.all(
            rows.map(async ({ file_path, ...track }) => {
                if (track.download_status === 'completed') {
                    if (!files.has(file_path)) files.set(file_path, this.media.hasAudio(file_path));
                    if (!(await files.get(file_path))) {
                        track.download_status = 'failed';
                        track.audio_url = null;
                        track.last_error = 'MP3 absent du disque.';
                    }
                }
                return track;
            })
        );
    }

    getPath(id, audio) {
        return this.repository.getPath(id, audio);
    }

    // Garder la réservation SQL jusqu’à la fin de l’import.
    async recover(id, bytes = null) {
        const imported = await this.repository.transaction(async (db) => {
            const song = await this.repository.lockTrack(db, id);
            if (!song || (!bytes && song.download_status === 'pending')) return null;
            if (song.download_status === 'completed' && (await this.media.hasAudio(song.file_path)))
                return null;
            if (bytes) {
                await this.media.checkSpace();
                const file = await this.media.store(song, true, AbortSignal.timeout(IMPORT_TIMEOUT), bytes);
                await this.repository.markImported(db, id, file.relative);
            } else {
                await this.repository.requeue(db, id);
            }
            return song;
        });
        if (bytes && imported) this.discord?.added(imported);
        return Boolean(imported);
    }

    backlog() {
        return this.repository.backlog();
    }
}

module.exports = MusicService;
