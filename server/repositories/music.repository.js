const AlbumRepository = require('./album.repository');
const { AUDIUS_ATTEMPT } = require('../services/download-policy');

const FIELDS = `m.id, m.spotify_id, m.title, m.artist, m.album_id, m.duration, m.track_number,
    m.created_at, m.download_status, m.discovery, m.last_error, m.source_url,
    CASE WHEN m.download_status = 'failed' THEN m.next_attempt END AS next_attempt,
    a.title AS album, a.artist AS album_artist, a.release_date, a.cover_image_url, a.cover_color,
    'https://open.spotify.com/track/' || m.spotify_id AS spotify_url,
    CASE WHEN a.cover_path IS NOT NULL THEN '/albums/' || a.id || '/cover'
         ELSE a.cover_image_url END AS cover_url,
    CASE WHEN m.download_status = 'completed' AND m.file_path IS NOT NULL
         THEN '/tracks/' || m.id || '/audio' END AS audio_url`;

class MusicRepository {
    constructor(pool) {
        this.pool = pool;
        this.albums = new AlbumRepository(pool);
    }

    async transaction(work) {
        const db = await this.pool.connect();
        try {
            await db.query('BEGIN');
            const result = await work(db);
            await db.query('COMMIT');
            return result;
        } catch (error) {
            await db.query('ROLLBACK');
            throw error;
        } finally {
            db.release();
        }
    }

    saveBatch(tracks, albums, plays, discovery) {
        return this.transaction(async (db) => {
            const ids = await this.albums.saveAll([...albums.values()], db);
            const values = [...tracks.values()].map((t) => ({
                spotify_id: t.id,
                title: t.name,
                artist: t.artists.map((a) => a.name).join(', '),
                album_id: ids.get(t.album.id),
                duration: t.duration_ms,
                track_number: t.track_number,
            }));
            const result = await db.query(
                `
                INSERT INTO music (spotify_id, title, artist, album_id, duration, track_number, discovery)
                SELECT t.*, $2 FROM jsonb_to_recordset($1) AS t(spotify_id text, title text,
                    artist text, album_id integer, duration integer, track_number integer)
                ON CONFLICT (spotify_id) DO NOTHING
            `,
                [JSON.stringify(values), discovery]
            );
            const credits = [...tracks.values()].flatMap((t) =>
                t.artists.map((a, position) => ({
                    track: t.id,
                    name: a.name,
                    artist_key: a.name.normalize('NFC').trim().toLowerCase(),
                    spotify_id: a.id,
                    position,
                }))
            );
            const source =
                'jsonb_to_recordset($1) AS c(track text,name text,artist_key text,spotify_id text,position integer)';
            const params = [JSON.stringify(credits)];
            await db.query(
                `INSERT INTO artists(name,artist_key,spotify_id)
                SELECT DISTINCT ON (artist_key) name,artist_key,spotify_id FROM ${source}
                ON CONFLICT(artist_key) DO UPDATE SET spotify_id=excluded.spotify_id
                WHERE artists.spotify_id IS NULL AND excluded.spotify_id IS NOT NULL`,
                params
            );
            await db.query(
                `DELETE FROM music_artists ma USING music m WHERE ma.music_id=m.id AND m.spotify_id=ANY($1::text[])`,
                [[...tracks.keys()]]
            );
            await db.query(
                `INSERT INTO music_artists(music_id,artist_id,position)
                SELECT m.id,a.id,c.position FROM ${source} JOIN artists a USING(artist_key)
                JOIN music m ON m.spotify_id=c.track`,
                params
            );
            let count = 0;
            if (plays.length) {
                const history = await db.query(
                    `
                    INSERT INTO listening_history (music_id, played_at)
                    SELECT m.id, p.played_at FROM jsonb_to_recordset($1) AS p(spotify_id text, played_at timestamptz)
                    JOIN music m USING (spotify_id) ON CONFLICT DO NOTHING
                `,
                    [JSON.stringify(plays)]
                );
                count = history.rowCount;
                await db.query(
                    `
                    UPDATE music SET discovery = false,
                        next_attempt = CASE WHEN download_status = 'failed' THEN NOW() ELSE next_attempt END,
                        attempts = CASE WHEN download_status = 'failed' THEN 0 ELSE attempts END
                    WHERE discovery AND spotify_id = ANY($1::text[])
                `,
                    [[...tracks.keys()]]
                );
            }
            return { inserted: result.rowCount, plays: count };
        });
    }

    async requestTrack(id) {
        const { rows } = await this.pool.query(
            `
            UPDATE music SET discovery=false, next_attempt=NOW(), download_status='pending',
                attempts=CASE WHEN download_status='failed' THEN 1 ELSE attempts END, last_error=NULL
            WHERE spotify_id=$1 AND download_status IN ('pending','failed')
            RETURNING id`,
            [id]
        );
        return rows.length > 0;
    }

    async list(limit, offset, history) {
        const { rows } = await this.pool.query(
            `
            SELECT ${FIELDS}, m.file_path ${history ? ', h.played_at' : ''}
            FROM music m LEFT JOIN album a ON a.id = m.album_id
            ${history ? 'JOIN listening_history h ON h.music_id = m.id' : ''}
            ORDER BY ${history ? 'h.played_at' : 'm.created_at'} DESC, m.id DESC
            LIMIT $1 OFFSET $2
        `,
            [limit, offset]
        );
        return rows;
    }

    async getPath(id, audio) {
        const { rows } = await this.pool.query(
            audio
                ? "SELECT file_path AS path FROM music WHERE id = $1 AND download_status = 'completed'"
                : 'SELECT cover_path AS path FROM album WHERE id = $1',
            [id]
        );
        return rows[0]?.path;
    }

    async lockTrack(db, id) {
        const { rows } = await db.query(
            `
            SELECT m.*, a.title AS album, a.spotify_id AS album_spotify_id, a.cover_image_url
            FROM music m JOIN album a ON m.album_id = a.id
            WHERE m.id = $1 AND m.download_status <> 'downloading'
            FOR UPDATE OF m
        `,
            [id]
        );
        return rows[0];
    }

    markImported(db, id, relative) {
        return db.query(
            `
            UPDATE music SET file_path = $2, source_url = NULL, download_status = 'completed',
                next_attempt = NULL, last_error = NULL WHERE id = $1
        `,
            [id, relative]
        );
    }

    requeue(db, id) {
        return db.query(
            `
            UPDATE music SET attempts = 1, download_status = 'pending', next_attempt = NOW(),
                last_error = NULL WHERE id = $1
        `,
            [id]
        );
    }

    async discoveryHistory() {
        const result = await this.pool
            .query(`SELECT m.id,m.spotify_id,m.artist, count(h.played_at)::int + count(h.played_at) FILTER (WHERE h.played_at>NOW()-interval '90 days')::int AS plays
        FROM music m LEFT JOIN listening_history h ON h.music_id=m.id
        GROUP BY m.id`);
        return result.rows;
    }
    async backlog() {
        const { rows } = await this.pool.query(
            `
            SELECT count(*)::int AS count FROM music
            WHERE discovery AND download_status <> 'completed' AND next_attempt IS NOT NULL AND attempts <= $1
        `,
            [AUDIUS_ATTEMPT]
        );
        return rows[0].count;
    }
}

module.exports = MusicRepository;
