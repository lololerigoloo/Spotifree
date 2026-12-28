/* eslint-disable no-console */
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
async function migrate(
    pool,
    file = path.join(process.env.SPOTIFREE_DATA_DIR || path.join(__dirname, '..'), 'accounts.sqlite')
) {
    let rows = [];
    if (fs.existsSync(file)) {
        const sqlite = new DatabaseSync(file, { readOnly: true });
        try {
            if (sqlite.prepare("SELECT name FROM sqlite_master WHERE name='artist_genres'").get())
                rows = sqlite
                    .prepare('SELECT * FROM artist_genres')
                    .all()
                    .map((r) => ({ ...r, genres: JSON.parse(r.genres) }));
        } finally {
            sqlite.close();
        }
    }
    const sql = fs
        .readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
        .split('-- Artistes et crédits')[1]
        .split('-- Fin des crédits')[0];
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        await db.query(sql);
        const data = [JSON.stringify(rows)];
        const source = 'jsonb_to_recordset($1) AS s(artist text, genres text[], updated bigint)';
        await db.query(
            `INSERT INTO artists(name,artist_key,genres,genres_updated_at)
            SELECT artist,artist,genres,to_timestamp(updated/1000.0) FROM ${source}
            ON CONFLICT(artist_key) DO UPDATE SET genres=excluded.genres,genres_updated_at=excluded.genres_updated_at
            WHERE artists.genres_updated_at IS NULL OR artists.genres_updated_at < excluded.genres_updated_at`,
            data
        );
        const {
            rows: [stats],
        } = await db.query(
            `SELECT
            (SELECT count(*)::int FROM artists) artists,
            (SELECT count(*)::int FROM music_artists) credits,
            (SELECT count(*)::int FROM music) tracks,
            (SELECT count(distinct music_id)::int FROM music_artists) linked,
            (SELECT count(*)::int FROM ${source} JOIN artists a ON a.artist_key=s.artist
              WHERE a.genres_updated_at>to_timestamp(s.updated/1000.0) OR
              (a.genres_updated_at=to_timestamp(s.updated/1000.0) AND a.genres=s.genres)) verified`,
            data
        );
        if (stats.verified !== rows.length || stats.tracks !== stats.linked)
            throw Error('Vérification incomplète');
        await db.query('COMMIT');
        return { ...stats, sqlite: rows.length };
    } catch (e) {
        await db.query('ROLLBACK');
        throw e;
    } finally {
        db.release();
    }
}
if (require.main === module) {
    const pool = require('./postgres');
    migrate(pool)
        .then(console.log)
        .catch((e) => {
            console.error(e.message);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}
module.exports = migrate;
