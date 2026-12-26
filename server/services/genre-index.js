const MAX_GENRES = 8,
    SECOND = 1000,
    MAX_AGE = 2419200000;
const { setTimeout: wait } = require('node:timers/promises');

const GAP = 1100,
    APPLE_GAP = 3200,
    TIMEOUT = 10000,
    RETRY = 60000;
const key = (name) => name.normalize('NFC').trim().toLowerCase();

// Un seul index et une seule file de requêtes pour le bureau et le téléphone.
class GenreIndex {
    constructor(db, request = globalThis.fetch, delay = wait, spotify = null) {
        this.request = request;
        this.delay = delay;
        this.controller = new AbortController();
        this.spotify = spotify;
        this.db = db;
        this.cache = new Map();
        this.ids = new Map();
        this.artists = [];
        this.retryAt = 0;
        this.refreshAt = 0;
        this.next = 0;
        this.nextApple = 0;
        this.resumeBrainz = 0;
    }

    async get(path) {
        const signal = this.controller.signal;
        await this.delay(Math.max(0, this.next - Date.now()), undefined, { signal });
        this.next = Date.now() + GAP;
        const response = await this.request('https://musicbrainz.org/ws/2/artist' + path, {
            headers: { 'User-Agent': 'Spotifree/1.0 (personal music library)', Accept: 'application/json' },
            signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
        });
        if (!response.ok) {
            this.resumeBrainz =
                Date.now() + Math.max(RETRY, (Number(response.headers?.get('retry-after')) || 0) * SECOND);
            throw new Error('MusicBrainz HTTP ' + response.status);
        }
        return response.json();
    }

    async musicBrainz(name) {
        const query = 'artist:"' + name.replace(/["\\]/g, ' ') + '"';
        const result = await this.get('?' + new URLSearchParams({ query, fmt: 'json', limit: '5' }));
        const artist = result.artists?.find((a) => key(a.name) === name);
        if (!artist?.id) return [];
        const data = await this.get('/' + encodeURIComponent(artist.id) + '?inc=genres&fmt=json');
        return (data.genres || [])
            .filter((g) => g.count > 0)
            .sort((a, b) => b.count - a.count)
            .slice(0, MAX_GENRES)
            .map((g) => g.name);
    }

    async lookup(name) {
        const id = this.ids.get(name);
        if (id && this.spotify && !this.controller.signal.aborted) {
            await this.delay(GAP, undefined, { signal: this.controller.signal });
            const genres = await this.spotify.artistGenres(id).catch(() => []);
            if (genres.length) return genres;
        }
        if (Date.now() >= this.resumeBrainz) {
            try {
                const tags = await this.musicBrainz(name);
                if (tags.length) return tags;
            } catch {
                this.resumeBrainz = Math.max(this.resumeBrainz, Date.now() + RETRY);
            }
        }
        const signal = this.controller.signal;
        signal.throwIfAborted();
        await this.delay(Math.max(0, this.nextApple - Date.now()), undefined, { signal });
        this.nextApple = Date.now() + APPLE_GAP;
        const params = new URLSearchParams({ term: name, entity: 'musicArtist', country: 'CA', limit: '5' });
        const response = await this.request('https://itunes.apple.com/search?' + params, {
            signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
        });
        if (!response.ok) {
            this.retryAt =
                Date.now() + Math.max(RETRY, (Number(response.headers?.get('retry-after')) || 0) * SECOND);
            throw new Error('Apple HTTP ' + response.status);
        }
        const data = await response.json();
        const artist = data.results?.find((a) => a.artistName && key(a.artistName) === name);
        return artist?.primaryGenreName ? [key(artist.primaryGenreName)] : [];
    }

    async record(artist, genres) {
        const name = key(artist);
        const {
            rows: [row],
        } = await this.db.query(
            `INSERT INTO artists(name,artist_key,genres,genres_updated_at)
        VALUES($1,$2,$3,now()) ON CONFLICT(artist_key) DO UPDATE SET
        genres=ARRAY(SELECT tag FROM unnest(excluded.genres || artists.genres) WITH ORDINALITY AS g(tag,pos)
        GROUP BY tag ORDER BY min(pos) LIMIT $4), genres_updated_at=now() RETURNING genres,genres_updated_at`,
            [artist, name, genres.slice(0, MAX_GENRES), MAX_GENRES]
        );
        this.cache.set(name, { genres: row.genres, updated: +row.genres_updated_at });
    }

    async run(pending) {
        for (const artist of pending) {
            if (this.controller.signal.aborted) break;
            const genres = await this.lookup(artist);
            if (this.controller.signal.aborted) break;
            await this.record(artist, genres);
        }
    }

    async snapshot(music) {
        if (Date.now() >= this.refreshAt) {
            this.refresh ??= music
                .getAllMusic()
                .then(async (tracks) => {
                    const { rows } = await this.db.query(
                        'SELECT artist_key,spotify_id,genres,genres_updated_at FROM artists'
                    );
                    for (const row of rows) {
                        if (row.spotify_id) this.ids.set(row.artist_key, row.spotify_id);
                        if (row.genres_updated_at)
                            this.cache.set(row.artist_key, {
                                genres: row.genres,
                                updated: +row.genres_updated_at,
                            });
                    }
                    const counts = new Map();
                    for (const t of tracks) {
                        if (!t.audio_url) continue;
                        const artist = key(t.artist.split(', ')[0]);
                        if (artist) counts.set(artist, (counts.get(artist) || 0) + 1);
                    }
                    this.artists = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
                    this.refreshAt = Date.now() + RETRY;
                })
                .finally(() => {
                    this.refresh = null;
                });
            await this.refresh;
        }
        const pending = this.artists.filter(
            (a) => !this.cache.has(a) || Date.now() - this.cache.get(a).updated > MAX_AGE
        );
        const paused = Date.now() < this.retryAt;
        if (!paused && !this.worker && pending.length) {
            this.worker = this.run(pending)
                .catch(() => {
                    this.retryAt = Math.max(this.retryAt, Date.now() + RETRY);
                })
                .finally(() => {
                    this.worker = null;
                });
        }
        return {
            genres: Object.fromEntries(
                this.artists
                    .filter((a) => this.cache.get(a)?.genres.length)
                    .map((a) => [a, this.cache.get(a).genres])
            ),
            pending: pending.length,
            paused,
        };
    }

    async stop() {
        this.controller.abort();
        await this.worker;
    }
}
module.exports = GenreIndex;
