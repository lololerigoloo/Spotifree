export const clean = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export const time = (seconds) =>
    !Number.isFinite(seconds)
        ? '–:––'
        : Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
export function unique(tracks) {
    const seen = new Set();
    return tracks.filter((track) => {
        if (seen.has(track.id)) return false;
        seen.add(track.id);
        return true;
    });
}

// Liste stable pour la journée, avec un mélange d'écoutes et de découvertes disponibles.
export function dailyMix(tracks) {
    const today = new Date().toLocaleDateString('fr-CA');
    const score = (track) => {
        let seed = 0;
        for (const char of today + track.spotify_id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
        return seed >>> 0;
    };
    const sorted = tracks.filter((t) => t.audio_url).sort((a, b) => score(a) - score(b));
    const known = sorted.filter((t) => !t.discovery);
    const fresh = sorted.filter((t) => t.discovery);
    const result = [];
    while ((fresh.length || known.length) && result.length < 30) {
        result.push(result.length % 2 ? fresh.shift() || known.shift() : known.shift() || fresh.shift());
    }
    return result;
}

export function groupTracks(tracks, artists) {
    const byKey = new Map();
    for (const track of tracks) {
        for (const key of artists ? track.artist.split(', ') : [String(track.album_id)]) {
            if (!byKey.has(key)) byKey.set(key, { key, name: artists ? key : track.album, tracks: [] });
            byKey.get(key).tracks.push(track);
        }
    }
    return Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export function playableTracks(tracks) {
    return tracks.filter((t) => t.download_status === 'completed' && t.audio_url);
}

// Répartit les artistes de l’historique entre les mix et complète avec leurs autres titres.
export function mixesFor(tracks, recent) {
    const map = new Map();
    for (const t of [...recent, ...tracks]) {
        const artist = t.artist.split(', ')[0];
        if (!map.has(artist)) map.set(artist, new Map());
        map.get(artist).set(t.id, t);
    }
    const groups = [...map.values()];
    const mixes = Array.from({ length: Math.min(8, groups.length) }, () => []);
    groups.forEach((group, i) => mixes[i % mixes.length].push([...group.values()]));
    return mixes.map((groups) => {
        const songs = [];
        for (let i = 0; songs.length < 30 && groups.some((g) => g[i]); i++) {
            for (const group of groups) if (group[i] && songs.length < 30) songs.push(group[i]);
        }
        return songs;
    });
}

export function varied(tracks, limit = 20) {
    const artists = new Set();
    const albums = new Set();
    const items = [];
    for (const t of tracks) {
        const key = t.artist.split(', ')[0];
        if (!artists.has(key) && !albums.has(t.album_id)) {
            items.push(t);
            albums.add(t.album_id);
            artists.add(key);
        }
        if (items.length === limit) break;
    }
    return items;
}
