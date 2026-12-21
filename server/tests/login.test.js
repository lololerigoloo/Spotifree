const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const request = require('supertest');
const { createLoginApp } = require('../routes/spotify.router');

let root, file, exchange, app, browser;
beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'spotifree-login-'));
    file = path.join(root, '.env');
    await fs.writeFile(file, 'PORT=5020\nSPOTIFY_REFRESH_TOKEN=old\n');
    exchange = jest.fn(async () => Response.json({ refresh_token: 'updated' }));
    app = createLoginApp({ env: { CLIENT_ID: 'test', CLIENT_SECRET: 'test' }, request: exchange, file });
    browser = request.agent(app);
});
afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
});

async function login() {
    const response = await browser.get('/login').expect(302);
    const url = new URL(response.headers.location);
    expect(url.origin).toBe('https://accounts.spotify.com');
    expect(url.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:3000/callback');
    expect(url.searchParams.get('scope')).toContain('user-read-currently-playing');
    return url.searchParams.get('state');
}

test('le retour enregistre le jeton et redirige vers une confirmation rechargeable sans code', async () => {
    const state = await login();
    const url = '/callback?code=example&state=' + state;
    await browser
        .get(url)
        .expect(302)
        .expect('Location', '/spotify')
        .expect('Referrer-Policy', 'no-referrer');
    expect(await fs.readFile(file, 'utf8')).toBe('PORT=5020\nSPOTIFY_REFRESH_TOKEN=updated\n');
    expect(exchange.mock.calls[0][1].body.get('redirect_uri')).toBe('http://127.0.0.1:3000/callback');
    await browser.get('/spotify').expect(200, /connecté/);
    await browser.get('/spotify').expect(200, /connecté/);
    await browser.get(url).expect(302).expect('Location', '/spotify/expired');
    expect(exchange).toHaveBeenCalledTimes(1);
    await login();
});

test('une autre session ou une autorisation refusée ne modifie pas le compte', async () => {
    const state = await login();
    await request(app)
        .get('/callback?code=x&state=' + state)
        .expect(302)
        .expect('Location', '/spotify/expired');
    await browser
        .get('/callback?error=access_denied&state=' + state)
        .expect(302)
        .expect('Location', '/spotify/cancelled');
    expect(exchange).not.toHaveBeenCalled();
    expect(await fs.readFile(file, 'utf8')).toContain('TOKEN=old');
});

test('une erreur Spotify conserve le jeton précédent et permet une nouvelle connexion', async () => {
    const state = await login();
    exchange.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await browser
        .get('/callback?code=example&state=' + state)
        .expect(302)
        .expect('Location', '/spotify/error');
    expect(await fs.readFile(file, 'utf8')).toContain('TOKEN=old');
    await login();
});
