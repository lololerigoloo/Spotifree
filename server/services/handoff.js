const express = require('express');
const { HTTP_STATUS: H } = require('../utils/http');
const MAX_ID = 2147483647,
    MAX_SECONDS = 86400,
    MAX_QUEUE = 50000,
    MAX_REQUEST = 100;
const ids = (list) =>
    Array.isArray(list) &&
    list.length <= MAX_QUEUE &&
    list.every((id) => Number.isInteger(id) && id > 0 && id <= MAX_ID);

const streams = new Map();
const HEARTBEAT = 20000;
module.exports = function handoff(app, db) {
    app.get('/account/playback/events', (req, res) => {
        const clients = streams.get(req.account) ?? new Set();
        streams.set(req.account, clients);
        clients.add(res);
        res.set({
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-store',
            'X-Accel-Buffering': 'no',
        });
        res.write(': ready\n\n');
        const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT);
        res.on('close', () => {
            clearInterval(heartbeat);
            clients.delete(res);
            if (!clients.size) streams.delete(req.account);
        });
    });
    app.get('/account/playback', async (req, res) => {
        const { rows } = await db.query(
            'SELECT device,state,saved_at FROM spotifree_private.playback WHERE username=$1',
            [req.account]
        );
        res.set('Cache-Control', 'no-store').json(rows[0] || null);
    });
    app.put('/account/playback', express.json({ limit: '2mb' }), async (req, res) => {
        const { device, claim, state } = req.body || {};
        if (
            typeof device !== 'string' ||
            !/^[a-f0-9]{32}$/.test(device) ||
            typeof claim !== 'boolean' ||
            !state ||
            !ids(state.queue) ||
            !Number.isInteger(state.index) ||
            !state.queue[state.index] ||
            !Number.isFinite(state.position) ||
            state.position < 0 ||
            state.position > MAX_SECONDS ||
            typeof state.playing !== 'boolean' ||
            typeof state.shuffle !== 'boolean' ||
            ![0, 1, 2].includes(state.repeat) ||
            !ids(state.original) ||
            (state.dj !== null && (typeof state.dj !== 'string' || state.dj.length > MAX_REQUEST))
        )
            return res.sendStatus(H.BAD_REQUEST);
        // Une sauvegarde tardive de l’ancien appareil ne peut pas reprendre la main.
        const { rows } = await db.query(
            `INSERT INTO spotifree_private.playback(username,device,state)
        VALUES($1,$2,$3) ON CONFLICT(username) DO UPDATE SET device=excluded.device,state=excluded.state,saved_at=now()
        WHERE playback.device=excluded.device OR $4 RETURNING device`,
            [req.account, device, state, claim]
        );
        if (claim && rows.length) {
            for (const client of streams.get(req.account) ?? []) client.write('data: ' + device + '\n\n');
        }
        res.sendStatus(rows.length ? H.NO_CONTENT : H.CONFLICT);
    });
};

module.exports.close = () => {
    for (const clients of streams.values()) for (const client of clients) client.end();
};
