// Réservation atomique. Une réservation abandonnée expire après dix minutes.
const CLAIM_AUDIO = `
    WITH candidate AS (
        SELECT m.id FROM music m
        WHERE m.download_status <> 'completed' AND m.next_attempt <= now()
          AND (NOT m.discovery OR $1)
        ORDER BY m.discovery, m.next_attempt, m.attempts, m.id DESC
        FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE music m SET download_status = 'downloading', next_attempt = now() + interval '10 minutes'
    FROM candidate c, album a WHERE m.id = c.id AND m.album_id = a.id
    RETURNING m.*, a.spotify_id AS album_spotify_id, a.title AS album, a.number_of_tracks, a.cover_image_url`;
const CLAIM_COVER = `
    WITH candidate AS (
        SELECT a.id FROM album a
        WHERE a.cover_path IS NULL AND a.cover_image_url IS NOT NULL AND a.cover_next_attempt <= now()
          AND ($1 OR EXISTS (SELECT 1 FROM music WHERE album_id = a.id AND NOT discovery))
        ORDER BY a.cover_attempts, a.id DESC FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE album a SET cover_next_attempt = now() + interval '10 minutes'
    FROM candidate c WHERE a.id = c.id RETURNING a.*`;

class DownloadRepository {
    constructor(pool) {
        this.pool = pool;
    }

    async claim(audio, idle) {
        const { rows } = await this.pool.query(audio ? CLAIM_AUDIO : CLAIM_COVER, [idle]);
        return rows[0];
    }

    release(audio, id) {
        return this.pool.query(
            audio
                ? `
            UPDATE music SET download_status = 'pending', next_attempt = now()
            WHERE id = $1 AND download_status = 'downloading'`
                : `
            UPDATE album SET cover_next_attempt = now() WHERE id = $1`,
            [id]
        );
    }

    retry(audio, id, reason, attempts, delay) {
        return this.pool.query(
            audio
                ? `
            UPDATE music SET download_status = CASE WHEN $2::text IS NULL THEN 'pending' ELSE 'failed' END,
                last_error = $2, attempts = $3, next_attempt = now() + $4::int * interval '1 minute'
            WHERE id = $1`
                : `
            UPDATE album SET cover_error = $2, cover_attempts = $3,
                cover_next_attempt = now() + $4::int * interval '1 minute'
            WHERE id = $1`,
            [id, reason, attempts, delay]
        );
    }

    async complete(audio, id, file) {
        if (audio) {
            const result = await this.pool.query(
                `
                UPDATE music SET file_path = $2, source_url = $3, download_status = 'completed',
                    next_attempt = NULL, last_error = NULL WHERE id = $1 AND download_status = 'downloading'
            `,
                [id, file.relative, file.source]
            );
            return result.rowCount > 0;
        }
        await this.pool.query(
            `
            UPDATE album SET cover_path = $2, cover_color = $3, folder_path = spotify_id,
                cover_next_attempt = NULL, cover_error = NULL WHERE id = $1
        `,
            [id, file.relative, file.color ?? null]
        );
    }
}

module.exports = DownloadRepository;
