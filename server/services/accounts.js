const { randomBytes, createHash, createHmac, timingSafeEqual } = require('node:crypto');
const credentials = require('./credentials');
const migrate = require('../db/migrate-accounts');
const express = require('express');
const { HTTP_STATUS: H } = require('../utils/http');

const MINUTE = 60000,
    WINDOW = 300000,
    MAX_FAILURES = 5,
    BUSY = 429,
    SECOND = 1000;
const SESSION_SECONDS = 2592000,
    TOKEN_BYTES = 32,
    MAX_ID = 2147483647;
const digest = (value) => createHash('sha256').update(value).digest();
const valid = (id) => Number.isSafeInteger(id) && id > 0 && id <= MAX_ID;
function users(env) {
    const result = new Map();
    for (const key of Object.keys(env)) {
        if (!/^(ADMIN|ACCOUNT_\d+)_USERNAME$/.test(key)) continue;
        const username = env[key].trim(),
            password = env[key.replace(/USERNAME$/, 'PASSWORD')];
        if (username && password && !result.has(username)) result.set(username, digest(password));
    }
    return result;
}
class Accounts {
    constructor(env = process.env, pool) {
        this.users = users(env);
        this.owner = env.ADMIN_USERNAME?.trim();

        this.registrations = new Map();
        this.failures = new Map();
        this.db = pool;
    }
    initialize(file) {
        return migrate(this.db, this.users, file);
    }
    // Lie la session au mot de passe actuel sans enregistrer celui-ci dans SQLite.
    proof(token, username, expires, key) {
        return createHmac('sha256', key)
            .update(JSON.stringify([token, username, expires]))
            .digest();
    }
    async account(username) {
        const {
            rows: [row],
        } = await this.db.query(
            `SELECT profile,revision,(SELECT email FROM spotifree_private.credentials WHERE username=$1) AS email, ARRAY(SELECT track FROM spotifree_private.favorites WHERE username=$1 ORDER BY sequence DESC) AS liked FROM spotifree_private.users WHERE username=$1`,
            [username]
        );
        return { username, owner: username === this.owner, ...row };
    }
    async register(req, res) {
        const now = Date.now();
        for (const [ip, state] of this.registrations) if (state.until <= now) this.registrations.delete(ip);
        const state = this.registrations.get(req.ip) || { count: 0, until: now + MINUTE };
        this.registrations.set(req.ip, state);
        if (++state.count > MAX_FAILURES)
            return res.set('Retry-After', String(Math.ceil((state.until - now) / SECOND))).sendStatus(BUSY);
        const email = credentials.normalize(req.body?.email);
        if ([...this.users.keys(), this.owner].some((name) => name && credentials.normalize(name) === email))
            return res.sendStatus(H.CONFLICT);
        try {
            const user = await credentials.register(this.db, email, req.body?.password);
            if (!user) return res.sendStatus(H.BAD_REQUEST);
            return this.session(res, user.username, user.key);
        } catch (error) {
            if (error.code === '23505') return res.sendStatus(H.CONFLICT);
            throw error;
        }
    }
    async login(req, res) {
        const { password } = req.body || {};
        const username = req.body?.username ?? req.body?.email;
        const email = credentials.normalize(username);
        const expected = typeof username === 'string' && this.users.get(username);
        const now = Date.now();
        for (const [key, state] of this.failures) if (state.until <= now) this.failures.delete(key);
        const keys = ['ip:' + req.ip];
        if (expected || email.includes('@')) keys.push('user:' + (expected ? username : email));
        const locked = () =>
            Math.max(
                0,
                ...keys
                    .map((key) => this.failures.get(key))
                    .filter((s) => s?.count >= MAX_FAILURES)
                    .map((s) => s.until - now)
            );
        const wait = (ms) => res.set('Retry-After', String(Math.ceil(ms / SECOND))).sendStatus(BUSY);
        if (locked()) return wait(locked());
        const user = expected
            ? typeof password === 'string' && timingSafeEqual(digest(password), expected)
                ? { username, key: expected }
                : null
            : await credentials.verify(this.db, email, password);
        if (!user) {
            for (const key of keys) {
                const s = this.failures.get(key) || { count: 0, until: now + WINDOW };
                if (++s.count >= MAX_FAILURES) s.until = now + MINUTE;
                this.failures.set(key, s);
            }
            return locked() ? wait(locked()) : res.sendStatus(H.UNAUTHORIZED);
        }
        for (const key of keys) this.failures.delete(key);
        return this.session(res, user.username, user.key);
    }
    async session(res, username, key) {
        const now = Date.now();
        await this.db.query('DELETE FROM spotifree_private.sessions WHERE expires <= $1', [now]);
        const token = randomBytes(TOKEN_BYTES).toString('hex');
        const expires = now + SESSION_SECONDS * SECOND;
        await this.db.query('INSERT INTO spotifree_private.sessions VALUES($1,$2,$3,$4)', [
            digest(token),
            username,
            expires,
            this.proof(token, username, expires, key),
        ]);
        res.cookie('spotifree_http', token, {
            httpOnly: true,
            sameSite: 'strict',
            maxAge: SESSION_SECONDS * SECOND,
        });
        res.json(await this.account(username));
    }
    mount(app) {
        app.use('/account', (req, res, next) => {
            res.set('Cache-Control', 'no-store');
            next();
        });
        app.post('/account/register', express.json({ limit: '4kb' }), (req, res) => this.register(req, res));
        app.post('/account/login', express.json({ limit: '4kb' }), (req, res) => this.login(req, res));
        app.use(async (req, res, next) => {
            const token = req.headers.cookie?.match(/(?:^|;\s*)spotifree_http=([a-f0-9]{64})(?:;|$)/)?.[1];
            if (!token) return res.sendStatus(H.UNAUTHORIZED);
            const hash = digest(token);
            const {
                rows: [session],
            } = await this.db.query(
                'SELECT username,expires::float8 AS expires,proof,password_hash FROM spotifree_private.sessions LEFT JOIN spotifree_private.credentials USING(username) WHERE token_hash=$1',
                [hash]
            );
            if (!session) return res.sendStatus(H.UNAUTHORIZED);
            if (
                session.expires <= Date.now() ||
                !(session.password_hash || this.users.has(session.username)) ||
                !timingSafeEqual(
                    session.proof,
                    this.proof(
                        token,
                        session.username,
                        session.expires,
                        session.password_hash || this.users.get(session.username)
                    )
                )
            ) {
                await this.db.query('DELETE FROM spotifree_private.sessions WHERE token_hash=$1', [hash]);
                return res.sendStatus(H.UNAUTHORIZED);
            }
            if (req.get('X-Account') && req.get('X-Account') !== encodeURIComponent(session.username))
                return res.sendStatus(H.UNAUTHORIZED);
            req.account = session.username;
            req.sessionKey = hash;
            next();
        });
        require('./handoff')(app, this.db);
        app.get('/account', async (req, res) => res.json(await this.account(req.account)));
        app.post('/account/logout', async (req, res) => {
            await this.db.query('DELETE FROM spotifree_private.sessions WHERE token_hash=$1', [
                req.sessionKey,
            ]);
            res.clearCookie('spotifree_http', {
                httpOnly: true,
                sameSite: 'strict',
            }).sendStatus(H.NO_CONTENT);
        });
        app.put('/account/profile', express.json({ limit: '8mb' }), async (req, res) => {
            const { profile: p, revision } = req.body || {};
            const string = (v) => typeof v === 'string';
            const array = (v, check) => Array.isArray(v) && v.every(check);
            if (
                !Number.isInteger(revision) ||
                !p ||
                (p.name !== undefined && !string(p.name)) ||
                !array(p.imports, string) ||
                !array(p.skipped, valid) ||
                !array(
                    p.recent,
                    (h) => valid(h?.id) && string(h.date) && Number.isFinite(Date.parse(h.date))
                ) ||
                !array(p.playlists, (v) => string(v?.id) && string(v.name) && array(v.ids, valid))
            )
                return res.sendStatus(H.BAD_REQUEST);
            const result = await this.db.query(
                'UPDATE spotifree_private.users SET profile=$1,revision=revision+1 WHERE username=$2 AND revision=$3 RETURNING revision',
                [p, req.account, revision]
            );
            res.status(result.rows.length ? H.SUCCESS : H.CONFLICT).json(await this.account(req.account));
        });
        app.put('/account/likes', express.json({ limit: '256kb' }), async (req, res) => {
            const { id, liked, importIds } = req.body || {};
            if (Array.isArray(importIds) && req.account === this.owner && importIds.every(valid)) {
                await this.db.query(
                    'INSERT INTO spotifree_private.favorites(username,track) SELECT $1,unnest($2::int[]) ON CONFLICT DO NOTHING',
                    [req.account, [...new Set(importIds)].reverse()]
                );
            } else if (valid(id) && typeof liked === 'boolean') {
                await this.db.query(
                    liked
                        ? 'INSERT INTO spotifree_private.favorites(username,track) VALUES($1,$2) ON CONFLICT DO NOTHING'
                        : 'DELETE FROM spotifree_private.favorites WHERE username=$1 AND track=$2',
                    [req.account, id]
                );
            } else return res.sendStatus(H.BAD_REQUEST);
            res.json(await this.account(req.account));
        });
    }
}
module.exports = Accounts;
