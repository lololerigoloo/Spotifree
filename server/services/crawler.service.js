/* eslint-disable no-console */
const { HTTP_STATUS } = require('../utils/http');

const INTERVAL = 300000;
const MAX_BACKLOG = 100;
const SEARCHES = 5;
const { DiscoveryService } = require('./discovery.service');

class CrawlerService {
    constructor(spotifyService, musicService, downloads) {
        this.discovery = new DiscoveryService();
        this.spotifyService = spotifyService;
        this.musicService = musicService;
        this.downloads = downloads;
        this.interval = null;
        this.active = null;
        this.lastCrawl = null;
        this.lastError = null;
        this.playing = null;
        this.totalInserted = 0;
        this.lastResult = null;
        this.stopping = false;
    }

    start() {
        if (this.isRunning() || this.stopping) return;
        const tick = () => {
            if (!this.active) this.crawl().catch((error) => console.error('Spotify :', error.message));
        };
        this.interval = setInterval(tick, INTERVAL);
        tick();
    }

    async stop() {
        clearInterval(this.interval);
        this.interval = null;
        this.stopping = true;
        await Promise.allSettled([this.active, this.downloads.stop()]);
        this.stopping = false;
    }

    isRunning() {
        return this.interval !== null;
    }

    getStatus() {
        return {
            running: this.isRunning(),
            preferences: this.discovery.options,
            crawling: Boolean(this.active),
            lastCrawl: this.lastCrawl,
            totalInserted: this.totalInserted,
            interval: INTERVAL,
            playing: this.playing,
            lastError: this.lastError,
            lastResult: this.lastResult,
            downloads: this.downloads.status(),
        };
    }

    async getStatusWithStorage() {
        const storage = await this.musicService.media.storage
            .inspect()
            .catch(() => ({ unavailable: true, paused: true }));
        return { ...this.getStatus(), storage };
    }

    crawl() {
        if (this.active || this.stopping) {
            const error = new Error('Crawler déjà en cours');
            error.status = HTTP_STATUS.CONFLICT;
            throw error;
        }
        this.active = this.sync()
            .catch((error) => {
                this.lastError = error.message;
                throw error;
            })
            .finally(() => {
                this.active = null;
            });
        return this.active;
    }

    async sync() {
        this.downloads.setIdle(false);
        this.playing = null;
        this.lastError = null;
        const items = await this.spotifyService.getRecentlyPlayed();
        const saved = await this.musicService.save(items);
        const result = { fetched: items.length, ...saved, discoveries: 0 };
        this.totalInserted += saved.inserted;
        this.lastCrawl = new Date();
        this.lastResult = result;
        if (this.stopping) return result;

        // L'historique reste utilisable même avec un ancien jeton sans accès au lecteur.
        this.downloads.start();
        try {
            this.playing = await this.spotifyService.isPlaying();
            if (
                this.playing === false &&
                !this.stopping &&
                !(await this.musicService.media.storage.inspect()).paused
            ) {
                this.downloads.setIdle(true);
                this.downloads.start();
                result.discoveries = await this.discover(items);
                this.totalInserted += result.discoveries;
                if (!this.stopping) this.downloads.start();
            }
        } catch (error) {
            this.lastError = error.message;
            console.warn('Spotify :', error.message);
        }
        return result;
    }

    async discover(items) {
        const remaining = MAX_BACKLOG - (await this.musicService.backlog());
        if (remaining <= 0) return 0;
        return this.discovery.discover(this, items, remaining, SEARCHES);
    }

    async getTracks() {
        return this.musicService.getAllMusic();
    }
}

module.exports = CrawlerService;
