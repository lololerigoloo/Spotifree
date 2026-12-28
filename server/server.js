/* eslint-disable no-console */
const Accounts = require('./services/accounts');
const migrateArtists = require('./db/migrate-artists');
const GenreIndex = require('./services/genre-index');
const MobileServer = require('./mobile');
const createApp = require('./app');
const pool = require('./db/postgres');
const { HTTP_STATUS } = require('./utils/http');
const spotifyLogin = require('./routes/spotify.router');
const SpotifyService = require('./services/spotify.service');
const MusicService = require('./services/music.service');
const DownloadService = require('./services/download.service');
const MediaService = require('./services/media.service');
const DiscordService = require('./services/discord.service');
const CrawlerService = require('./services/crawler.service');

const DEFAULT_PORT = 5020;
const PORT = Number(process.env.PORT) || DEFAULT_PORT;

class Server {
    constructor() {
        this.discord = new DiscordService();
        this.media = new MediaService({ discord: this.discord });
        const music = new MusicService(pool, this.media, this.discord);
        const downloads = new DownloadService(pool, this.media, this.discord);
        this.crawler = new CrawlerService(new SpotifyService(), music, downloads);
        this.accounts = new Accounts(process.env, pool);
        this.genres = music.genres = new GenreIndex(pool, undefined, undefined, this.crawler.spotifyService);
        this.mobile = new MobileServer({
            accounts: this.accounts,
            music,
            media: this.media,
            crawler: this.crawler,
        });
        this.app = createApp({
            accounts: this.accounts,
            mobile: this.mobile,
            port: PORT,
            loginReady: () => this.loginServer?.listening,
            music,
            downloads,
            crawler: this.crawler,
            media: this.media,
            discord: this.discord,
        });
    }

    async launch() {
        await this.accounts.initialize();
        const file = require('node:path').join(
            process.env.SPOTIFREE_DATA_DIR || __dirname,
            'accounts.sqlite'
        );
        const db = new (require('node:sqlite').DatabaseSync)(file);
        if (db.prepare("SELECT name FROM sqlite_master WHERE name='artist_genres'").get()) {
            await migrateArtists(pool);
            if (!db.prepare("SELECT name FROM sqlite_master WHERE name='artist_genres_backup'").get())
                db.exec('ALTER TABLE artist_genres RENAME TO artist_genres_backup');
        }
        db.close();
        this.server = this.app.listen(
            PORT,
            process.env.SPOTIFREE_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1',
            (error) => {
                // Express 5 transmet aussi les échecs d’écoute au callback.
                if (error) {
                    console.error(
                        error.code === 'EADDRINUSE'
                            ? `Le port ${PORT} est déjà utilisé. Aucun nouveau crawler lancé.`
                            : error.message
                    );
                    process.exitCode = 1;
                    return;
                }
                console.log(`Serveur sur http://127.0.0.1:${PORT}`);
                console.log(`Swagger sur http://127.0.0.1:${PORT}/api`);

                this.mobile.start();
                if (PORT !== spotifyLogin.PORT) this.loginServer = spotifyLogin.listenForLogin();
                this.media.storage.inspect().catch((error) => console.error('Stockage', error.message));

                // Démarrage automatique du crawler
                if (process.env.CRAWLER_ENABLED !== 'false') {
                    this.crawler.start();
                }
            }
        );
    }

    /**
     * Arrête le serveur et ferme les connexions PostgreSQL.
     */
    async shutdown() {
        console.log('Arrêt du serveur...');

        if (this.loginServer?.listening) {
            await new Promise((resolve) => this.loginServer.close(resolve));
        }
        require('./services/handoff').close();
        this.mobile.stop();
        await this.crawler.stop();

        if (this.server) {
            await new Promise((resolve, reject) => {
                this.server.close((err) => {
                    if (err) return reject(err);
                    resolve();
                });
            });
        }

        await this.discord.stop();
        await this.genres.stop();

        await pool.end();

        console.log('Serveur arrêté');
    }
}

const server = new Server();

// Démarrage uniquement si le fichier est exécuté directement
if (require.main === module) {
    server.launch().catch(async (error) => {
        console.error('Démarrage impossible :', error.message);
        process.exitCode = 1;
        await server.shutdown();
    });

    const shutdown = () => {
        server.shutdown().catch((err) => {
            if (!err.status || err.status >= HTTP_STATUS.SERVER_ERROR) console.error(err.message);
            process.exitCode = 1;
        });
    };

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
}

module.exports = server;
