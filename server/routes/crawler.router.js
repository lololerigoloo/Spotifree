const express = require('express');
const { HTTP_STATUS } = require('../utils/http');

const MAX_QUERY = 150;
function spotifyError(res, error) {
    const message = /Quota Spotify/.test(error.message)
        ? 'Quota Spotify atteint. Réessaie plus tard.'
        : 'Spotify indisponible. Vérifie ta connexion Spotify.';
    res.status(HTTP_STATUS.SERVER_ERROR).json({ error: message });
}

class CrawlerRouter {
    /**
     * @param {import('../services/crawler.service')} crawlerService
     */
    constructor(crawlerService) {
        this.crawlerService = crawlerService;
        this.router = express.Router();
        this.configureRoutes();
    }

    /**
     * Configure les routes pour la gestion du crawler.
     */
    configureRoutes() {
        const crawler = this.crawlerService;
        for (const type of ['options', 'signals']) {
            this.router.post('/' + type, (req, res) => {
                if (!crawler.discovery.save(type, req.body))
                    return res.status(HTTP_STATUS.BAD_REQUEST).json({ error: 'Paramètres invalides.' });
                res.json(crawler.discovery.options);
            });
        }
        this.router.get('/search', async (req, res) => {
            const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
            if (!query || query.length > MAX_QUERY) return res.sendStatus(HTTP_STATUS.BAD_REQUEST);
            try {
                res.json(await crawler.spotifyService.searchTracks(query));
            } catch (error) {
                spotifyError(res, error);
            }
        });

        this.router.post('/download/:id', async (req, res) => {
            const { id } = req.params;
            if (!/^[a-zA-Z0-9]{22}$/.test(id)) return res.sendStatus(HTTP_STATUS.BAD_REQUEST);
            if (crawler.stopping) return res.sendStatus(HTTP_STATUS.CONFLICT);
            if ((await crawler.musicService.media.storage.inspect()).paused)
                return res.sendStatus(HTTP_STATUS.INSUFFICIENT_STORAGE);
            let track;
            try {
                track = await crawler.spotifyService.getTrack(id);
            } catch (error) {
                return spotifyError(res, error);
            }
            if (!track || track.id !== id || track.is_playable === false)
                return res.sendStatus(HTTP_STATUS.NOT_FOUND);
            const queued = await crawler.musicService.requestTrack(track);
            if (queued && !crawler.stopping) crawler.downloads.start();
            res.json({ queued });
        });

        // Démarrer le crawler
        this.router.post('/start', async (req, res) => {
            if (this.crawlerService.isRunning())
                return res.status(HTTP_STATUS.CONFLICT).json({ error: 'Le crawler est déjà en cours' });

            await this.crawlerService.start();

            res.status(HTTP_STATUS.SUCCESS).json({ message: 'Crawler démarré' });
        });

        // Arrêter le crawler
        this.router.post('/stop', async (req, res) => {
            if (
                !this.crawlerService.isRunning() &&
                !this.crawlerService.getStatus().downloads.workers &&
                !this.crawlerService.getStatus().crawling
            )
                return res.status(HTTP_STATUS.CONFLICT).json({ error: 'Le crawler est déjà arrêté' });

            await this.crawlerService.stop();

            res.status(HTTP_STATUS.SUCCESS).json({ message: 'Crawler arrêté' });
        });

        // Obtenir l'état du crawler
        this.router.get('/status', async (req, res) => {
            res.status(HTTP_STATUS.SUCCESS).json(await this.crawlerService.getStatusWithStorage());
        });

        // Récupérer les musiques trouvées
        this.router.get('/tracks', async (req, res) => {
            const tracks = await this.crawlerService.getTracks();

            res.status(HTTP_STATUS.SUCCESS).json(tracks);
        });

        // Lancer une récupération unique
        this.router.post('/crawl', async (req, res) => {
            if (this.crawlerService.isRunning())
                return res.status(HTTP_STATUS.CONFLICT).json({ error: 'Le crawler est déjà en cours' });

            const result = await this.crawlerService.crawl();

            res.status(HTTP_STATUS.SUCCESS).json(result);
        });
    }
}

module.exports = CrawlerRouter;
