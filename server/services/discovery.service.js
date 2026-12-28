const fs = require('node:fs');
const path = require('node:path');
const FILE = path.resolve(process.env.SPOTIFREE_DATA_DIR || path.join(__dirname, '..'), '.discovery.json');
const DEFAULTS = { surprise: 15, similar: 35, genres: [], likeWeight: 4, avoidSkips: true };
const STYLES = [
    'jazz',
    'funk',
    'afrobeat',
    'reggae',
    'classical',
    'techno',
    'salsa',
    'blues',
    'ambient',
    'metal',
    'country',
    'punk',
    'soul',
    'k-pop',
    'house',
    'folk',
    'latin',
    'disco',
    'bossa nova',
    'drum and bass',
];
const MAX_GENRES = 10,
    MAX_NAME = 40,
    MAX_IDS = 20000,
    MAX_WEIGHT = 10,
    PERCENT = 100,
    PAGES = 10,
    PAGE_SIZE = 10,
    MAX_PER_SEARCH = 3;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const key = (name) => name.trim().toLowerCase();
function weights(rows, signals, options) {
    const scores = new Map();
    const liked = new Set(signals.liked);
    const counts = (ids) => {
        const m = new Map();
        for (const id of ids) m.set(id, (m.get(id) || 0) + 1);
        return m;
    };
    const local = counts(signals.recent),
        skips = counts(signals.skipped);
    for (const row of rows) {
        const skipped = options.avoidSkips ? skips.get(row.id) || 0 : 0;
        const plays = Number(row.plays) + Math.max(0, (local.get(row.id) || 0) - skipped);
        const value = Math.sqrt(plays) + (liked.has(row.id) ? options.likeWeight : 0);
        for (const name of row.artist.split(', ')) {
            const id = key(name);
            const score = scores.get(id) || { name, total: 0, skips: 0 };
            score.total += value;
            score.skips += skipped;
            scores.set(id, score);
        }
    }
    return [...scores.values()]
        .filter((s) => s.total > 0)
        .map((s) => ({ name: s.name, weight: s.total / (1 + s.skips) }));
}
function weighted(pool) {
    let n = Math.random() * pool.reduce((sum, a) => sum + a.weight, 0);
    return pool.find((a) => (n -= a.weight) < 0) || pool.at(-1);
}
class DiscoveryService {
    constructor(file = FILE) {
        this.file = file;
        this.options = { ...DEFAULTS };
        this.signals = { liked: [], recent: [], skipped: [] };
        this.genres = new Map();
        this.turn = 0;
        try {
            const data = JSON.parse(fs.readFileSync(file, 'utf8'));
            this.options = data.options;
            this.signals = data.signals;
        } catch (e) {
            if (e.code !== 'ENOENT') throw e;
        }
    }
    save(type, data) {
        if (!data) return false;
        let options = this.options,
            signals = this.signals;
        if (type === 'options') {
            const { surprise, similar, genres, likeWeight, avoidSkips } = data;
            if (
                ![surprise, similar, likeWeight].every((v) => Number.isInteger(v) && v >= 0) ||
                surprise + similar > PERCENT ||
                likeWeight > MAX_WEIGHT ||
                typeof avoidSkips !== 'boolean' ||
                !Array.isArray(genres) ||
                genres.length > MAX_GENRES ||
                genres.some(
                    (g) => typeof g !== 'string' || !g.trim() || g.length > MAX_NAME || /["\r\n]/.test(g)
                )
            )
                return false;
            options = { surprise, similar, likeWeight, avoidSkips, genres: [...new Set(genres.map(key))] };
        } else {
            const { liked, recent, skipped } = data;
            if (
                ![liked, recent, skipped].every(
                    (a) =>
                        Array.isArray(a) &&
                        a.length <= MAX_IDS &&
                        a.every((id) => Number.isSafeInteger(id) && id > 0)
                )
            )
                return false;
            signals = { liked, recent, skipped };
        }
        const json = JSON.stringify({ options, signals });
        if (json !== JSON.stringify({ options: this.options, signals: this.signals })) {
            fs.writeFileSync(this.file + '.tmp', json, { mode: 0o600 });
            fs.renameSync(this.file + '.tmp', this.file);
            this.options = options;
            this.signals = signals;
        }
        return true;
    }
    async discover(crawler, items, remaining, searches) {
        const { musicService: music, spotifyService: spotify } = crawler;
        const rows = await music.repository.discoveryHistory();
        const known = new Set(rows.map((r) => r.spotify_id));
        const artists = new Map();
        for (const { track } of items)
            for (const artist of track?.artists || [])
                if (artist?.name && artist.id) artists.set(key(artist.name), artist);
        const options = this.options;
        const pool = weights(rows, this.signals, options);
        const familiar = new Set(pool.map((a) => key(a.name)));
        const found = new Map();
        const seeds = pool.map((a) => ({ ...a, id: artists.get(key(a.name))?.id }));
        const seed = weighted(seeds.filter((a) => a.id && !this.genres.has(a.id)));
        if (seed && spotify.artistGenres && options.similar && !options.genres.length) {
            const genres = await spotify.artistGenres(seed.id).catch(() => []);
            this.genres.set(seed.id, genres);
            if (genres.length) await music.genres?.record(seed.name, genres);
        }
        const preferred = options.genres.length
            ? options.genres
            : seeds.flatMap((a) => this.genres.get(a.id) || []);
        const other = STYLES.filter((g) => !preferred.includes(g));
        const used = new Set();
        for (let i = 0; i < searches && found.size < remaining && !crawler.stopping; i++) {
            const roll = (this.turn++ * STEP + START) % PERCENT;
            const surprise = roll < options.surprise;
            const similar = !surprise && roll < options.surprise + options.similar;
            const candidates = seeds.filter((s) => !used.has(s.name));
            const artist = weighted(candidates.length ? candidates : seeds);
            const genre = surprise ? pick(other) : similar ? pick(preferred) : null;
            const offset = Math.floor(Math.random() * PAGES) * PAGE_SIZE;
            let matches, searchedGenre;
            if ((genre || !artist) && spotify.searchGenre) {
                searchedGenre = genre || pick(other);
                matches = await spotify.searchGenre(searchedGenre, offset);
            } else if (artist) {
                used.add(artist.name);
                matches = await spotify.searchArtist(artist, i === 0 ? 0 : offset);
            } else break;
            let added = 0;
            for (const track of matches) {
                if (!track?.id || known.has(track.id) || found.has(track.id) || !track.artists?.length)
                    continue;
                if ((genre || !artist) && familiar.has(key(track.artists[0].name))) continue;
                if (searchedGenre) await music.genres?.record(track.artists[0].name, [searchedGenre]);
                found.set(track.id, { track });
                if (++added >= MAX_PER_SEARCH || found.size >= remaining) break;
            }
        }
        return (await music.save([...found.values()], true)).inserted;
    }
}
// Parcours des 100 valeurs dans un ordre dispersé pour espacer les surprises.
const STEP = 37,
    START = 75;
module.exports = { DiscoveryService, weights };
