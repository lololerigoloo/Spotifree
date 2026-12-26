import { clean, playableTracks, unique } from './music.js';

const words = (s) =>
    clean(s)
        .replace(/[^\p{L}\d]+/gu, ' ')
        .trim();
const has = (text, term) => term && (' ' + text + ' ').includes(' ' + term + ' ');
const aliases = [
    ['rap', 'hip hop', 'hiphop'],
    ['rap francais', 'french hip hop', 'french rap'],
    ['rap quebecois', 'quebec hip hop', 'quebec rap'],
    ['electro', 'electronique', 'electronic', 'edm'],
    ['rnb', 'r b', 'rhythm and blues'],
    ['classique', 'classical'],
    ['j pop', 'jpop'],
    ['k pop', 'kpop'],
];
const moods = [
    [
        'calme chill detente relax etude concentration doux',
        ['ambient', 'acoustic', 'piano', 'lo fi', 'chill', 'downtempo', 'bossa nova', 'soft rock'],
    ],
    [
        'sport gym entrainement energique courir energie',
        ['metal', 'punk', 'hard rock', 'edm', 'drum and bass', 'techno', 'dance', 'trap'],
    ],
    [
        'soiree fete party danser danse',
        ['dance', 'funk', 'disco', 'house', 'reggaeton', 'dancehall', 'electropop'],
    ],
];

export function djLibrary(tracks, genres, { liked, history, skipped }) {
    const favorites = new Set(liked);
    const plays = new Map(),
        skips = new Map(),
        affinity = new Map();
    const count = (map, id, amount = 1) => map.set(id, (map.get(id) || 0) + amount);
    for (const { id } of history) count(plays, id);
    for (const id of skipped) count(skips, id);
    const recent = new Set(history.slice(0, 8).map((t) => t.id));
    const rows = unique(playableTracks(tracks)).map((track) => {
        const artist = track.artist.split(', ')[0].trim();
        const tags = genres[artist.normalize('NFC').toLowerCase()];
        const styles = Array.isArray(tags) ? tags : [];
        const favorite = favorites.has(track.id);
        const listens = plays.get(track.id) || 0;
        const penalty = 1 + 3 * (skips.get(track.id) || 0);
        const score = ((favorite ? 5 : 0) + Math.sqrt(listens)) / penalty;
        count(affinity, artist, score);
        return {
            track,
            artist,
            styles,
            favorite,
            listens,
            penalty,
            score,
            recent: recent.has(track.id),
            decade: Math.floor(parseInt(track.release_date, 10) / 10) * 10,
            text: words([track.artist, track.title, track.album].join(' ')),
            tags: styles.map(words),
        };
    });
    for (const row of rows) {
        row.fresh = !row.favorite && !row.listens;
        row.weight =
            ((1 + row.score + Math.sqrt(affinity.get(row.artist))) / row.penalty) * (row.recent ? 0.25 : 1);
    }
    return rows;
}

export function djSuggestions(rows, input) {
    const scores = new Map();
    function add(label, weight) {
        scores.set(label, (scores.get(label) || 0) + weight);
    }
    for (const row of rows) {
        for (const tag of row.styles) add(tag, row.weight * 2);
        add(row.artist, row.weight);
        if (row.decade) add('Années ' + row.decade, 0.3);
    }
    const query = words(input);
    const sorted = [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a));
    if (query) {
        const matches = sorted.filter(
            (s) => words(s).includes(query) || words(s).includes(query.split(' ').at(-1))
        );
        if (matches.length) return matches.slice(0, 6);
    }
    const presets = [];
    if (rows.some((r) => r.favorite)) presets.push('Mes favoris');
    if (rows.some((r) => r.fresh)) presets.push('Découvertes');
    if (rows.some((r) => r.listens && !r.recent)) presets.push('À réécouter');
    return [...new Set([...presets, ...sorted])].slice(0, 8);
}

export function djMatches(rows, input) {
    const request = words(input);
    if (!request || ['pour moi', 'surprends moi', 'mix', 'dj'].includes(request)) return rows;
    const exact = rows.filter((r) => words(r.track.artist) === request || words(r.artist) === request);
    if (exact.length) return exact;
    let pool = rows;
    if (/\b(favoris|aimes|likes)\b/.test(request)) pool = pool.filter((r) => r.favorite);
    if (/\b(decouvertes?|inedits?)\b/.test(request)) pool = pool.filter((r) => r.fresh);
    if (has(request, 'reecouter')) pool = pool.filter((r) => r.listens && !r.recent);
    const era = request.match(/\b((?:19|20)\d0|\d0)s?\b/);
    if (era) {
        const year = Number(era[1]);
        const decade = year >= 100 ? year : year + (year >= 30 ? 1900 : 2000);
        pool = pool.filter((r) => r.decade === decade);
    }
    const term = request
        .replace(era?.[0] || '', '')
        .replace(
            /\b(je|veux|voudrais|ecouter|l|d|dans|avec|peu|genre|plutot|joue|mets|donne|fais|moi|des|les|un|une|du|de|la|le|mes|pour|en|annees|ans|style|mix|musique|titres?|chansons?|favoris|aimes|likes|decouvertes?|inedits?|a|reecouter)\b/g,
            ' '
        )
        .replace(/ +/g, ' ')
        .trim();
    if (!term) return era || pool !== rows ? pool : [];
    const alternatives = term
        .split(/ et | ou /)
        .map((part) => {
            const mood = moods.find(([names]) => has(names, part));
            if (mood) return [part, ...mood[1]];
            if (part === 'electro' || part === 'electronique')
                return ['electronic', 'electro', 'edm', 'dance', 'house', 'techno', 'trance', 'electropop'];
            if (part === 'rap') return ['rap', 'hip hop', 'hiphop', 'trap'];
            return aliases.find((group) => group.includes(part)) || [part];
        })
        .flat();
    return pool.filter((r) => alternatives.some((t) => r.tags.some((tag) => has(tag, t)) || has(r.text, t)));
}

// Tirage pondéré sans remise. Réserver régulièrement une place aux titres encore inconnus.
export function djOrder(rows, avoidId, random = Math.random) {
    const ranked = rows
        .map((row) => ({ row, rank: -Math.log(1 - random()) / row.weight }))
        .sort((a, b) => b.rank - a.rank)
        .map((item) => item.row);
    const known = ranked.filter((r) => !r.fresh),
        fresh = ranked.filter((r) => r.fresh);
    const result = [];
    let previous;
    while (known.length || fresh.length) {
        const preferFresh = result.length % 4 === 2;
        const first = preferFresh ? fresh : known;
        const second = preferFresh ? known : fresh;
        const different = (r) => (previous ? r.artist !== previous : r.track.id !== avoidId);
        // Regarder quelques candidats sans décaler toute la file à chaque tirage.
        let row;
        for (const list of [first, second]) {
            const limit = result.length ? 8 : list.length;
            for (let i = list.length - 1; i >= Math.max(0, list.length - limit); i--) {
                if (!different(list[i])) continue;
                [row] = list.splice(i, 1);
                break;
            }
            if (row) break;
        }
        row ??= first.pop() || second.pop();
        result.push(row.track);
        previous = row.artist;
    }
    return result;
}
