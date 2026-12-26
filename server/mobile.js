const express = require('express');
const { networkInterfaces } = require('node:os');
const path = require('node:path');
const libraryRouter = require('./routes/library.router');
const { HTTP_STATUS: H } = require('./utils/http');

const PORT = 5080;
const dist = path.resolve(__dirname, '../client/dist');

function address(setting) {
    if (!setting) return;
    return Object.entries(networkInterfaces())
        .filter(([name]) => setting !== 'auto' || /^(wl|en|eth|Wi-Fi|Ethernet)/i.test(name))
        .sort(([a], [b]) => Number(/^wl/i.test(b)) - Number(/^wl/i.test(a)))
        .flatMap(([, entries]) => entries)
        .find(
            ({ address, internal }) =>
                !internal &&
                /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address) &&
                (setting === 'auto' || address === setting)
        )?.address;
}

class MobileServer {
    constructor({ music, media, crawler, accounts }) {
        this.host = address(process.env.MOBILE_HOST);
        const app = (this.app = express());
        app.use((req, res, next) => {
            res.set('Cache-Control', 'private, no-store');
            res.set('X-Frame-Options', 'DENY');
            const origin = req.get('origin');
            if (req.get('host') !== this.host + ':' + PORT || (origin && origin !== this.url))
                return res.sendStatus(H.FORBIDDEN);
            next();
        });
        app.use(express.static(dist));
        accounts.mount(app);
        app.use((req, res, next) =>
            ['GET', 'HEAD'].includes(req.method) ? next() : res.sendStatus(H.FORBIDDEN)
        );
        app.get('/crawler/tracks', async (req, res) => res.json(await crawler.getTracks()));
        app.get('/crawler/status', async (req, res) => {
            const { storage, running, connected, lastCrawl } = await crawler.getStatusWithStorage();
            res.json({ storage, running, connected, lastCrawl });
        });
        app.use(libraryRouter(music, media));
        app.use((err, req, res, next) => {
            if (res.headersSent) return next(err);
            res.sendStatus(err.status || H.SERVER_ERROR);
        });
    }
    get url() {
        return 'http://' + this.host + ':' + PORT;
    }
    info() {
        return this.listener?.listening ? { url: this.url } : {};
    }
    start() {
        if (this.host)
            this.listener = this.app
                .listen(PORT, this.host)
                .on('error', (error) => process.emitWarning('Accès mobile indisponible ' + error.code));
    }
    stop() {
        this.listener?.close();
        this.listener?.closeAllConnections();
    }
}
module.exports = MobileServer;
