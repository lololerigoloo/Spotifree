const Accounts = require('../services/accounts');
const request = require('supertest');
const express = require('express');
const MobileServer = require('../mobile');
let accounts, app;
const login = (agent, username = 'alice', password = 'test-alice') =>
    agent.post('/account/login').send({ username, password });
const { PGlite } = require('@electric-sql/pglite');
let pg;
const pool = {
    connect: async () => ({ ...pool, release() {} }),
    query: (sql, args) => (sql.includes('CREATE SCHEMA') ? pg.exec(sql) : pg.query(sql, args)),
};
beforeAll(async () => {
    pg = new PGlite();
}, 30000);
afterAll(async () => pg.close());
beforeEach(async () => {
    await pg.exec('DROP SCHEMA IF EXISTS spotifree_private CASCADE');

    accounts = new Accounts(
        {
            ADMIN_USERNAME: 'alice',
            ADMIN_PASSWORD: 'test-alice',
            ACCOUNT_1_USERNAME: 'bob',
            ACCOUNT_1_PASSWORD: 'test-bob',
        },
        pool
    );
    await accounts.initialize(null);
    app = express();
    accounts.mount(app);
});
afterEach(() => {
    jest.restoreAllMocks();
});

test('Deux sessions partagent les favoris, un autre compte reste isolé', async () => {
    const a = request.agent(app),
        b = request.agent(app),
        c = request.agent(app);
    await a.get('/account').expect(401);
    await login(a).expect(200);
    await login(b).expect(200);
    await login(c, 'bob', 'test-bob').expect(200);
    await a
        .put('/account/likes')
        .send({ importIds: [2, 1, 2] })
        .expect(200);
    await b.put('/account/likes').send({ id: 3, liked: true }).expect(200);
    expect((await a.get('/account')).body.liked).toEqual([3, 2, 1]);
    await a.put('/account/likes').send({ id: 2, liked: false }).expect(200);
    expect((await b.get('/account')).body.liked).toEqual([3, 1]);
    expect((await c.get('/account')).body.liked).toEqual([]);
    await c.put('/account/likes').set('X-Account', 'alice').send({ id: 5, liked: true }).expect(401);
    await a.post('/account/logout').expect(204);
    await a.get('/account').expect(401);
    await b.get('/account').expect(200);
});
test('Le cinquième échec bloque aussi un mot de passe valide pendant 60 secondes', async () => {
    let now = Date.now();
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const a = request.agent(app);
    for (let i = 0; i < 4; i++) await login(a, 'alice', 'non').expect(401);
    await login(a, 'alice', 'non').expect(429).expect('Retry-After', '60');
    now += 59000;
    await login(a).expect(429).expect('Retry-After', '1');
    await login(a, 'bob', 'test-bob').expect(429);
    now += 1000;
    await login(a).expect(200);
});
test('Sur le réseau mobile les favoris restent accessibles et les commandes sont bloquées', async () => {
    const mobile = new MobileServer({ accounts, crawler: { getTracks: async () => [] } });
    mobile.host = '192.168.0.7';
    const client = request(mobile.app),
        host = mobile.host + ':5080';
    await client.get('/crawler/tracks').set('Host', host).expect(401);
    await client.post('/pair').set('Host', host).expect(401);
    const r = await login(client).set('Host', host).expect(200);
    const cookie = r.headers['set-cookie'][0].split(';')[0];
    await client
        .put('/account/likes')
        .set('Host', host)
        .set('Cookie', cookie)
        .send({ id: 6, liked: true })
        .expect(200);
    await client.get('/crawler/tracks').set('Host', host).set('Cookie', cookie).expect(200);
    await client.post('/crawler/start').set('Host', host).set('Cookie', cookie).expect(403);
    await client.get('/account').set('Host', host).set('Origin', 'https://example.com').expect(403);
});

test('La session survit au redémarrage et expire exactement après 30 jours', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'spot-session-'));
    let instance;
    function restart(password = 'test-alice') {
        instance = new Accounts({ ADMIN_USERNAME: 'alice', ADMIN_PASSWORD: password }, pool);
        const api = express();
        instance.mount(api);
        return request(api);
    }
    try {
        const start = Date.now();
        const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
        const response = await login(restart()).expect(200);
        const header = response.headers['set-cookie'][0];
        expect(header).toContain('Max-Age=2592000');
        const cookie = header.split(';')[0];
        const client = restart();
        clock.mockReturnValue(start + 2592000000 - 1);
        await client.get('/account').set('Cookie', cookie).expect(200);
        clock.mockReturnValue(start + 2592000000);
        await client.get('/account').set('Cookie', cookie).expect(401);
        const next = await login(client).expect(200);
        await restart('nouveau')
            .get('/account')
            .set('Cookie', next.headers['set-cookie'][0].split(';')[0])
            .expect(401);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('Fusion multi-appareil avec contrôle de version et isolation', async () => {
    const a = request.agent(app),
        b = request.agent(app),
        other = request.agent(app);
    const { body } = await login(a);
    await login(b);
    await login(other, 'bob', 'test-bob');
    const profile = {
        ...body.profile,
        playlists: [{ id: 'x', name: 'Mix', ids: [1, 2] }],
        recent: [{ id: 1, date: new Date().toISOString() }],
    };
    await a.put('/account/profile').send({ profile, revision: 0 }).expect(200);
    await b.put('/account/profile').send({ profile: body.profile, revision: 0 }).expect(409);
    expect((await b.get('/account')).body.profile).toEqual(profile);
    expect((await other.get('/account')).body.profile.playlists).toEqual([]);
});

test('La reprise garde la file et refuse les anciennes sauvegardes après transfert', async () => {
    const a = request.agent(app),
        b = request.agent(app),
        other = request.agent(app);
    await login(a);
    await login(b);
    await login(other, 'bob', 'test-bob');
    const path = '/account/playback';
    const state = {
        queue: [2, 1, 3],
        index: 1,
        position: 65.8,
        repeat: 1,
        playing: true,
        shuffle: true,
        original: [1, 2, 3],
        dj: null,
    };
    const put = (agent, id, claim, s = state) =>
        agent.put(path).send({ device: id.repeat(32), claim, state: s });
    await put(a, 'a', true).expect(204);
    expect((await b.get(path)).body.state).toEqual(state);
    expect((await other.get(path)).body).toBeNull();
    await put(b, 'b', true).expect(204);
    await put(a, 'a', false).expect(409);
    await put(b, 'b', false, { ...state, index: 5 }).expect(400);
    expect((await b.get(path)).body.device).toBe('b'.repeat(32));
});

test('Inscription, mot de passe salé, connexion et refus des doublons', async () => {
    const client = request.agent(app);
    const data = { email: 'Test@example.org', password: 'exemple-unique-123' };
    const register = (body) => client.post('/account/register').send(body);
    await register({ ...data, password: 'court' }).expect(400);
    const { body } = await register(data).expect(200);
    expect(body.owner).toBe(false);
    expect(body.email).toBe('test@example.org');
    expect(body.password_hash).toBeUndefined();
    await client.get('/account').expect(200);
    await register({ ...data, email: body.email }).expect(409);
    await client.post('/account/logout').expect(204);
    await login(client, data.email, 'incorrect').expect(401);
    await login(client, body.email, data.password).expect(200);
    expect((await pg.query('SELECT * FROM spotifree_private.credentials')).rows[0].password_hash.length).toBe(
        64
    );
}, 20000);
