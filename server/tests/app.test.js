const request = require('supertest');
const createApp = require('../app');

function fixture(loginReady = true) {
    const status = { running: true, storage: { usedBytes: 10, limitBytes: 100 } };
    return createApp({
        port: 5020,
        loginReady: () => loginReady,
        discord: { status: () => ({ enabled: false }) },
        crawler: { getStatusWithStorage: async () => status, getTracks: async () => [{ id: 4 }] },
        music: { getAllMusic: async (limit, offset, history) => [{ limit, offset, history }] },
    });
}

test('le serveur assemble les routes et partage le même état de stockage', async () => {
    const app = fixture();
    const health = await request(app).get('/health').expect(200);
    const status = await request(app).get('/crawler/status').expect(200);
    expect(health.body.crawler).toEqual(status.body);
    expect(health.body.discord).toEqual({ enabled: false });
    await request(app)
        .get('/crawler/tracks')
        .expect(200, [{ id: 4 }]);
    await request(app)
        .get('/history?limit=10&offset=20')
        .expect(200, [{ limit: 10, offset: 20, history: true }]);
    await request(app).get('/api/').expect(200);
    await request(app).get('/introuvable').expect(404);
});

test('la connexion Spotify redirige seulement si le serveur de retour est disponible', async () => {
    await request(fixture()).get('/login').expect(302).expect('location', 'http://127.0.0.1:3000/login');
    await request(fixture(false)).get('/login').expect(500);
});

test('les origines non autorisées restent bloquées avant les routes locales', async () => {
    const app = fixture();
    await request(app).get('/health').set('Origin', 'https://example.org').expect(403);
    await request(app).get('/health').set('Origin', 'http://127.0.0.1:5173').expect(200);
});
