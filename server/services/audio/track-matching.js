const SECOND = 1000;
const TOLERANCE = 10;
const EXACT_DURATION = 2;
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

function normalize(text) {
    return text
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}

// Les titres multilingues comportent souvent deux graphies séparées par un tiret.
function simpleTitle(text) {
    return text
        .replace(/\s*[([](?:feat\.?|ft\.?|from)\s+[^)\]]+[)\]]/gi, '')
        .replace(/\s+[-–]\s+(?:single version|original version|remaster(?:ed)?(?: \d{4})?)$/i, '');
}

function titleVariants(text) {
    const title = simpleTitle(text);
    const parts = title.split(/\s+[-–]\s+/);
    const variants = [title];
    if (parts.length === 2 && JAPANESE.test(parts[0]) !== JAPANESE.test(parts[1])) variants.push(...parts);
    return variants.map((t) => normalize(t).replaceAll(' ', '')).filter(Boolean);
}

function selectSong(track, entries) {
    if (!(track.duration > 0)) return;
    const artist = track.artist.split(', ')[0];
    const names = [artist, ...Array.from(artist.matchAll(/\(([^)]+)\)/g), (m) => m[1])].map(normalize);
    const titles = titleVariants(track.title);
    const versions =
        /\b(live|remix|cover|karaoke|slowed|sped up|instrumental|nightcore|demo|acoustic|edit|dub)\b/g;
    const version = (title) => (normalize(title).match(versions) || []).sort().join(',');
    const candidates = [];
    for (const song of entries) {
        if (!song?.title || !(song.duration > 0) || !/^[\w-]{11}$/.test(song.id)) continue;
        if (!song.artists?.some((a) => names.includes(normalize(a)))) continue;
        if (version(song.title) !== version(track.title)) continue;
        const delta = Math.abs(song.duration - track.duration / SECOND);
        const exact = normalize(song.title) === normalize(track.title);
        const album = song.album && normalize(song.album) === normalize(track.album || '');
        const localized =
            album &&
            song.track_count > 1 &&
            song.track_count === track.number_of_tracks &&
            song.track_number > 0 &&
            song.track_number === track.track_number &&
            JAPANESE.test(song.title) !== JAPANESE.test(track.title);
        if (delta > (exact ? TOLERANCE : EXACT_DURATION)) continue;
        if (!exact && !localized && !titleVariants(song.title).some((t) => titles.includes(t))) continue;
        candidates.push({ id: song.id, score: delta - Number(exact) * 2 - Number(album) });
    }
    return candidates.sort((a, b) => a.score - b.score)[0]?.id;
}

function selectSoundCloud(track, entries) {
    const artist = normalize(track.artist.split(', ')[0]);
    const title = normalize(track.title);
    if (!artist || !title || !(track.duration > 0)) return;
    // Le compte qui publie peut différer de l’artiste crédité.
    return entries.find(
        (song) =>
            song &&
            /^https:\/\/soundcloud\.com\/[\w-]+\/[\w-]+$/.test(song.webpage_url) &&
            normalize(song.artists?.[0] || song.artist || song.uploader || '') === artist &&
            normalize(song.title || '') === title &&
            song.duration > 0 &&
            Math.abs(song.duration - track.duration / SECOND) <= EXACT_DURATION
    )?.webpage_url;
}

function selectVideo(track, entries) {
    const title = normalize(track.title.split(/\s+\(feat\.|\s+- remaster/i)[0]);
    const namedMix = /\s[-–]\s.+ remix$/i.test(track.title) ? title.replace(/ remix$/, ' mix') : null;
    const artist = normalize(track.artist.split(', ')[0]);
    const seconds = track.duration / SECOND;
    if (!title || !artist || !seconds) return;
    const candidates = [];
    for (const video of entries) {
        if (!video || !/^[\w-]{11}$/.test(video.id) || !video.duration || video.live_status === 'is_live')
            continue;
        const name = normalize(video.title || '');
        const channel = normalize(video.channel || video.uploader || '');
        const delta = Math.abs(video.duration - seconds);
        const official = channel === artist || channel === artist + ' topic';
        const versions = [
            'live',
            'remix',
            'karaoke',
            'slowed',
            'sped up',
            'speed up',
            'instrumental',
            'nightcore',
            'demo',
        ];
        const hasWord = (s, word) => (' ' + s + ' ').includes(' ' + word + ' ');
        const sameMix = namedMix && hasWord(name, namedMix) && !hasWord(name, 'edit');
        const compact = title.replaceAll(' ', '');
        const sameSpelling =
            delta <= EXACT_DURATION && (name === artist + ' ' + compact || name === compact + ' ' + artist);
        if (
            delta > TOLERANCE ||
            (!hasWord(name, title) && !sameMix && !sameSpelling) ||
            !(
                hasWord(name, artist) ||
                hasWord(channel, artist) ||
                channel === artist.replaceAll(' ', '') + 'vevo'
            ) ||
            (hasWord(name, 'cover') && !hasWord(title, 'cover') && !(official && delta <= EXACT_DURATION)) ||
            versions.some((v) => hasWord(name, v) && !hasWord(normalize(track.title), v))
        )
            continue;
        candidates.push({ id: video.id, score: delta + (official ? 0 : TOLERANCE) });
    }
    return candidates.sort((a, b) => a.score - b.score)[0]?.id;
}

module.exports = {
    simpleTitle,
    selectSong,
    selectSoundCloud,
    selectVideo,
    SECOND,
    TOLERANCE,
    EXACT_DURATION,
};
