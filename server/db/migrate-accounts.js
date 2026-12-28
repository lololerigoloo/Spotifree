/* eslint-disable no-console */
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
async function migrate(
    pool,
    users,
    file = path.join(process.env.SPOTIFREE_DATA_DIR || path.join(__dirname, '..'), 'accounts.sqlite')
) {
    const favorites = [],
        sessions = [];
    if (file && fs.existsSync(file)) {
        const source = new DatabaseSync(file, { readOnly: true });
        try {
            const has = source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?");
            if (has.get('favorites'))
                favorites.push(
                    ...source.prepare('SELECT username,track FROM favorites ORDER BY rowid').all()
                );
            if (has.get('sessions'))
                sessions.push(...source.prepare('SELECT * FROM sessions WHERE expires>?').all(Date.now()));
        } finally {
            source.close();
        }
    }
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        await db.query(fs.readFileSync(path.join(__dirname, 'accounts.sql'), 'utf8'));
        const names = new Set([
            ...users.keys(),
            ...favorites.map((r) => r.username),
            ...sessions.map((r) => r.username),
        ]);
        await db.query(
            'INSERT INTO spotifree_private.users(username) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING',
            [[...names]]
        );
        // Chaque ligne locale est importée une seule fois, même après une déconnexion ou un retrait.
        async function first(value) {
            const key = createHash('sha256').update(JSON.stringify(value)).digest('hex');
            return (
                await db.query(
                    'INSERT INTO spotifree_private.imports VALUES($1) ON CONFLICT DO NOTHING RETURNING source',
                    [key]
                )
            ).rows.length;
        }
        for (const { username, track } of favorites)
            if (await first([username, track]))
                await db.query(
                    'INSERT INTO spotifree_private.favorites(username,track) VALUES($1,$2) ON CONFLICT DO NOTHING',
                    [username, track]
                );
        for (const s of sessions)
            if (await first(Buffer.from(s.token_hash).toString('hex')))
                await db.query(
                    'INSERT INTO spotifree_private.sessions VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
                    [Buffer.from(s.token_hash), s.username, s.expires, Buffer.from(s.proof)]
                );
        await db.query('DELETE FROM spotifree_private.sessions WHERE expires <= $1', [Date.now()]);
        const { rows } = await db.query(
            'SELECT (SELECT count(*) FROM spotifree_private.users) AS users,(SELECT count(*) FROM spotifree_private.favorites) AS favorites,(SELECT count(*) FROM spotifree_private.sessions) AS sessions'
        );
        await db.query('COMMIT');
        return rows[0];
    } catch (e) {
        await db.query('ROLLBACK');
        throw e;
    } finally {
        db.release();
    }
}
module.exports = migrate;
if (require.main === module) {
    const pool = require('./postgres');
    const Accounts = require('../services/accounts');
    migrate(pool, new Accounts(process.env, pool).users)
        .then(console.log)
        .catch((e) => {
            console.error(e.message);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}
