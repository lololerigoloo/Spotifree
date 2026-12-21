/* eslint-disable no-console */
const MAX_ATTEMPTS = 4;
const { AUDIUS_ATTEMPT, RECHECK_MINUTES } = require('./download-policy');
const { HTTP_STATUS } = require('../utils/http');
const RETRY_MINUTES = 5;
const WORKERS = 2;
const IDLE_TTL = 300000;

const DownloadRepository = require('../repositories/download.repository');

class DownloadService {
    constructor(pool, media, discord) {
        this.jobs = new DownloadRepository(pool);
        this.media = media;
        this.discord = discord;
        this.idleUntil = 0;
        this.work = new Map();
        this.controller = new AbortController();
        this.lastError = null;
    }

    setIdle(idle) {
        this.idleUntil = idle ? Date.now() + IDLE_TTL : 0;
    }

    status() {
        return { workers: this.work.size, lastError: this.lastError, idle: Date.now() < this.idleUntil };
    }

    start() {
        if (this.controller.signal.aborted) this.controller = new AbortController();
        for (const audio of [true, false]) {
            for (let i = 0; i < WORKERS; i++) {
                const key = (audio ? 'mp3' : 'cover') + i;
                if (this.work.has(key)) continue;
                const worker = this.drain(audio, this.controller.signal)
                    .catch((error) => {
                        this.lastError = error.message;
                        console.error('Téléchargement :', error.message);
                    })
                    .finally(() => this.work.delete(key));
                this.work.set(key, worker);
            }
        }
        return Promise.all(this.work.values());
    }

    async stop() {
        this.setIdle(false);
        this.controller.abort();
        await Promise.all(this.work.values());
    }

    async drain(audio, signal) {
        while (!signal.aborted) {
            if ((await this.media.storage.inspect()).paused) return;
            const job = await this.jobs.claim(audio, Date.now() < this.idleUntil);
            if (!job) break;
            let file;
            try {
                signal.throwIfAborted();
                file = await this.media.store(job, audio, signal);
            } catch (error) {
                // Une pause de stockage ne consomme aucune tentative et libère la réservation.
                if (error.status === HTTP_STATUS.INSUFFICIENT_STORAGE) {
                    await this.jobs.release(audio, job.id);
                    return;
                }
                const attempts = (audio ? job.attempts : job.cover_attempts) + (signal.aborted ? 0 : 1);
                let retry = attempts >= MAX_ATTEMPTS ? null : RETRY_MINUTES * 2 ** (attempts - 1);
                if (audio && attempts >= AUDIUS_ATTEMPT) {
                    retry = attempts === AUDIUS_ATTEMPT ? 0 : RECHECK_MINUTES;
                }
                if (signal.aborted) retry = 0;
                const reason = signal.aborted ? null : error.message;
                if (reason) this.lastError = reason;
                const recorded = audio ? Math.min(attempts, AUDIUS_ATTEMPT + 1) : attempts;
                await this.jobs.retry(audio, job.id, reason, recorded, retry);
                continue;
            }
            const completed = await this.jobs.complete(audio, job.id, file);
            if (audio && completed) this.discord?.added(job);
        }
    }
}

module.exports = DownloadService;
