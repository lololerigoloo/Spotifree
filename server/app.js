/* eslint-disable no-console */
const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const { HTTP_STATUS } = require('./utils/http');
const spotifyLogin = require('./routes/spotify.router');
const CrawlerRouter = require('./routes/crawler.router');
const libraryRouter = require('./routes/library.router');

function createApp({ port, loginReady, crawler, music, media, downloads, discord, mobile, accounts }) {
    const app = express();
    const allowed = new Set(
        [
            'http://localhost:' + port,
            'http://localhost:5173',
            'http://127.0.0.1:5173',
            process.env.CLIENT_ORIGIN,
        ].filter(Boolean)
    );
    app.use((req, res, next) => {
        const origin = req.get('origin');
        if (origin && !allowed.has(origin) && origin !== 'http://127.0.0.1:' + port)
            return res.sendStatus(HTTP_STATUS.FORBIDDEN);
        next();
    });
    app.use(cors({ origin: true, credentials: true, exposedHeaders: ['Retry-After'] }));
    if (process.env.SPOTIFREE_CONTAINER === '1') {
        app.use(
            express.static(require('node:path').join(__dirname, '../client/dist'), { index: 'index.html' })
        );
    }
    if (accounts) {
        const protectedApi = express.Router();
        accounts.mount(protectedApi);
        protectedApi.use((req, res, next) =>
            req.account === accounts.owner || ['GET', 'HEAD'].includes(req.method)
                ? next()
                : res.sendStatus(HTTP_STATUS.FORBIDDEN)
        );
        app.use((req, res, next) =>
            ['/health', '/login', '/spotify'].includes(req.path) ? next() : protectedApi(req, res, next)
        );
    }
    app.get('/mobile', (req, res) => {
        if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.get('host')))
            return res.sendStatus(HTTP_STATUS.FORBIDDEN);
        res.set('Cache-Control', 'no-store').json(mobile?.info() || {});
    });

    app.use(express.urlencoded({ extended: true }));
    app.use(express.json({ limit: '2mb' }));

    // Le navigateur démarre et termine le flux sur la même adresse locale.
    if (port === spotifyLogin.PORT) {
        app.use(spotifyLogin.createLoginApp());
    } else {
        app.get(['/login', '/spotify'], (req, res) => {
            if (!loginReady()) {
                return res.status(HTTP_STATUS.SERVER_ERROR).send('Le port Spotify 3000 est indisponible.');
            }
            res.redirect(spotifyLogin.ORIGIN + req.path);
        });
    }

    app.use('/api', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
    app.use('/crawler', new CrawlerRouter(crawler).router);
    app.use(libraryRouter(music, media, downloads));
    app.get('/health', async (req, res) => {
        res.json({
            status: 'online',
            uptime: process.uptime(),
            discord: discord.status(),
            crawler: await crawler.getStatusWithStorage(),
        });
    });
    app.use((req, res) => res.status(HTTP_STATUS.NOT_FOUND).json({ error: 'Route inexistante' }));
    app.use((err, req, res, next) => {
        if (!err.status || err.status >= HTTP_STATUS.SERVER_ERROR) console.error(err.message);

        if (res.headersSent) return next(err);

        const status = err.status || HTTP_STATUS.SERVER_ERROR;

        res.status(status).json({
            error: status === HTTP_STATUS.SERVER_ERROR ? 'Erreur interne du serveur' : 'Requête invalide',
        });
    });
    return app;
}

module.exports = createApp;
