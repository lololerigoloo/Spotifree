/* eslint-disable no-console */
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { HTTP_STATUS } = require('../utils/http');

const PORT = 3000;
const ORIGIN = 'http://127.0.0.1:' + PORT;
const REDIRECT_URI = ORIGIN + '/callback';
const STATE_BYTES = 32;
const STATE_TTL = 600000;
const TIMEOUT = 15000;

async function saveToken(file, token) {
    const original = await fs.readFile(file, 'utf8');
    const line = 'SPOTIFY_REFRESH_TOKEN=' + token;
    const key = /^[ \t]*SPOTIFY_REFRESH_TOKEN[ \t]*=.*$/m;
    const updated = key.test(original) ? original.replace(key, () => line) : original + '\n' + line + '\n';
    const temp = file + '.' + crypto.randomUUID() + '.tmp';
    await fs.writeFile(temp, updated, { flag: 'wx', mode: 0o600 });
    try {
        await fs.rename(temp, file);
    } finally {
        await fs.rm(temp, { force: true });
    }
}

function createLoginApp({
    env = process.env,
    request = globalThis.fetch,
    file = path.resolve(process.env.SPOTIFREE_DATA_DIR || path.join(__dirname, '..'), '.env'),
} = {}) {
    const app = express();
    const clientId = env.SPOTIFY_CLIENT_ID || env.CLIENT_ID;
    const secret = env.SPOTIFY_CLIENT_SECRET || env.CLIENT_SECRET;
    const pending = new Map();
    let configured = Boolean(env.SPOTIFY_REFRESH_TOKEN);

    app.use((req, res, next) => {
        res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
        next();
    });

    app.get('/login', (req, res) => {
        if (!clientId || !secret)
            return res
                .status(HTTP_STATUS.SERVER_ERROR)
                .send('Configure CLIENT_ID et CLIENT_SECRET dans server/.env.');
        for (const [key, expiry] of pending) {
            if (expiry <= Date.now()) pending.delete(key);
        }
        const state = crypto.randomBytes(STATE_BYTES).toString('hex');
        pending.set(state, Date.now() + STATE_TTL);
        res.cookie('spotifree_state', state, {
            httpOnly: true,
            sameSite: 'lax',
            maxAge: STATE_TTL,
            path: '/callback',
        });
        const params = new URLSearchParams({
            client_id: clientId,
            response_type: 'code',
            redirect_uri: REDIRECT_URI,
            scope: 'user-read-recently-played user-read-currently-playing',
            state,
        });
        res.redirect('https://accounts.spotify.com/authorize?' + params);
    });

    app.get('/callback', async (req, res) => {
        const { code, state } = req.query;
        const cookie = req.headers.cookie?.split(/;\s*/).includes('spotifree_state=' + state);
        if (!cookie || !pending.has(state) || pending.get(state) <= Date.now()) {
            return res.redirect('/spotify/expired');
        }
        pending.delete(state);
        res.clearCookie('spotifree_state', { path: '/callback' });
        if (typeof code !== 'string' || !code) return res.redirect('/spotify/cancelled');
        try {
            const response = await request('https://accounts.spotify.com/api/token', {
                method: 'POST',
                headers: {
                    Authorization: 'Basic ' + Buffer.from(clientId + ':' + secret).toString('base64'),
                },
                body: new URLSearchParams({
                    grant_type: 'authorization_code',
                    code,
                    redirect_uri: REDIRECT_URI,
                }),
                signal: AbortSignal.timeout(TIMEOUT),
            });
            const data = await response.json();
            if (!response.ok || !data.refresh_token) return res.redirect('/spotify/error');
            await saveToken(file, data.refresh_token);
            configured = true;
            return res.redirect('/spotify');
        } catch {
            return res.redirect('/spotify/error');
        }
    });

    app.get('/spotify', (req, res) => {
        res.send(
            configured
                ? 'Compte Spotify connecté. Spotifree utilisera ce compte au prochain cycle. Tu peux fermer cet onglet.'
                : '<a href="/login">Connecter mon compte Spotify</a>'
        );
    });
    app.get('/spotify/expired', (req, res) => {
        res.send(
            'Ce lien de retour a expiré ou a déjà été utilisé. <a href="/spotify">Voir la connexion Spotify</a> · <a href="/login">Recommencer</a>'
        );
    });
    app.get('/spotify/cancelled', (req, res) => {
        res.send('Autorisation annulée. <a href="/login">Recommencer</a>');
    });
    app.get('/spotify/error', (req, res) => {
        res.send(
            'Connexion impossible. Vérifie les paramètres Spotify et le fichier .env. <a href="/login">Réessayer</a>'
        );
    });
    return app;
}

function listenForLogin() {
    const server = createLoginApp().listen(
        PORT,
        process.env.SPOTIFREE_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1',
        () => {
            console.log('Connexion Spotify sur ' + ORIGIN + '/login');
        }
    );
    server.on('error', (error) => {
        if (error.code !== 'EADDRINUSE') throw error;
        console.warn(
            'Port 3000 déjà utilisé. Si Spotifree est lancé, ouvre ' +
                ORIGIN +
                '/login. Sinon, libère le port puis relance le serveur.'
        );
    });
    return server;
}

if (require.main === module) listenForLogin();

module.exports = { createLoginApp, listenForLogin, PORT, ORIGIN };
