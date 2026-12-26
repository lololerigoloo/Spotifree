const { randomBytes, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const COST = 131072,
    RAM = 268435456,
    LENGTH = 64,
    SALT = 16,
    MIN = 12,
    MAX = 256,
    EMAIL_MAX = 254;
const dummy = randomBytes(SALT);
const normalize = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const hash = (password, salt) => derive(password, salt, LENGTH, { N: COST, r: 8, p: 1, maxmem: RAM });
async function register(db, email, password) {
    if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > EMAIL_MAX ||
        typeof password !== 'string' ||
        password.length < MIN ||
        password.length > MAX
    )
        return null;
    const salt = randomBytes(SALT);
    const passwordHash = await hash(password, salt);
    const username = randomUUID();
    await db.query(
        `WITH created AS (
        INSERT INTO spotifree_private.users(username,profile)
        VALUES ($1,jsonb_build_object('name',$2::text,'recent','[]'::jsonb,'playlists','[]'::jsonb,'imports','[]'::jsonb,'skipped','[]'::jsonb))
        RETURNING username)
        INSERT INTO spotifree_private.credentials(username,email,salt,password_hash)
        SELECT username,$3,$4,$5 FROM created`,
        [username, email.split('@')[0], email, salt, passwordHash]
    );
    return { username, key: passwordHash };
}
async function verify(db, email, password) {
    if (typeof password !== 'string' || password.length > MAX || !email.includes('@')) return null;
    const {
        rows: [row],
    } = await db.query(
        'SELECT username,salt,password_hash FROM spotifree_private.credentials WHERE email=$1',
        [email]
    );
    const result = await hash(password, row?.salt || dummy);
    return row && timingSafeEqual(result, row.password_hash) ? { username: row.username, key: result } : null;
}
module.exports = { normalize, register, verify };
