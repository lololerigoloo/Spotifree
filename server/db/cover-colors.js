/* eslint-disable no-console */
const path = require('node:path');
const pool = require('./postgres');
const { coverColor } = require('../services/cover-color');
const root = path.resolve(process.env.MEDIA_DIR || path.join(__dirname, '../media'));
const BATCH = 60,
    WORKERS = 3;
async function migrate() {
    await pool.query('ALTER TABLE album ADD COLUMN IF NOT EXISTS cover_color TEXT');
    const { rows } = await pool.query(
        'SELECT id, cover_path FROM album WHERE cover_path IS NOT NULL AND cover_color IS NULL'
    );
    console.log('Pochettes à traiter', rows.length);
    let updated = 0;
    while (rows.length) {
        const batch = rows.splice(0, BATCH);
        const colors = [];
        async function worker() {
            while (batch.length) {
                const row = batch.pop();
                if (!/^[a-zA-Z0-9]+\/cover\.jpg$/.test(row.cover_path)) continue;
                try {
                    colors.push({ ...row, color: await coverColor(path.join(root, row.cover_path)) });
                } catch {
                    console.warn('Pochette illisible, album', row.id);
                }
            }
        }
        await Promise.all(Array.from({ length: WORKERS }, worker));
        const result = await pool.query(
            `UPDATE album a SET cover_color=c.color FROM jsonb_to_recordset($1) AS c(id integer,cover_path text,color text) WHERE a.id=c.id AND a.cover_path=c.cover_path AND a.cover_color IS NULL`,
            [JSON.stringify(colors)]
        );
        updated += result.rowCount;
    }
    console.log('Albums mis à jour', updated);
    console.log(
        (
            await pool.query(
                `SELECT count(*) AS albums, count(cover_color) AS couleurs FROM album WHERE cover_path IS NOT NULL`
            )
        ).rows
    );
    console.log(
        (
            await pool.query(
                `SELECT count(*) AS telecharges, count(a.cover_color) AS avec_couleur FROM music m JOIN album a ON a.id=m.album_id WHERE m.download_status='completed'`
            )
        ).rows
    );
}
migrate()
    .catch((e) => {
        console.error(e.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
