import { useMemo } from 'react';
import { dailyMix, groupTracks, unique, playableTracks, mixesFor } from '../utils/music';

export function useCatalog({ tracks: allTracks, history, status, loading, error, ...rest }, localHistory) {
    const tracks = useMemo(() => playableTracks(allTracks), [allTracks]);
    const missing = useMemo(
        () =>
            allTracks
                .filter((t) => !t.audio_url || t.download_status !== 'completed')
                .sort((a, b) => Number(a.discovery) - Number(b.discovery)),
        [allTracks]
    );
    const byId = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
    const ids = (list) => list.map((id) => byId.get(id)).filter(Boolean);
    const listened = useMemo(
        () =>
            [
                ...localHistory
                    .map((h) => (byId.has(h.id) ? { ...byId.get(h.id), played_at: h.date } : null))
                    .filter(Boolean),
                ...history.filter((t) => byId.has(t.id)),
            ].sort((a, b) => b.played_at.localeCompare(a.played_at)),
        [localHistory, byId, history]
    );
    const recent = useMemo(() => unique(listened).slice(0, 30), [listened]);
    // Lancer un morceau du mix ne doit pas réorganiser les mix pendant la lecture.
    const mixes = useMemo(
        () => mixesFor(tracks, unique(history.map((t) => byId.get(t.id)).filter(Boolean))),
        [tracks, history, byId]
    );
    const mix = useMemo(() => dailyMix(tracks), [tracks]);
    const playable = useMemo(() => {
        const list = new Map();
        for (const t of [...recent, ...tracks]) if (t.audio_url) list.set(t.id, t);
        return [...list.values()];
    }, [recent, tracks]);
    const albumGroups = useMemo(() => groupTracks(tracks, false), [tracks]);
    const artistGroups = useMemo(() => groupTracks(tracks, true), [tracks]);
    const ready = status?.running && !status.lastError && !error;
    const storage = status?.storage;
    const statusText = error
        ? 'Hors connexion'
        : status?.lastError
          ? 'À vérifier'
          : loading
            ? 'Connexion…'
            : !status?.running
              ? 'En pause'
              : status.crawling
                ? 'Synchronisation'
                : 'Synchronisé';

    return {
        ...rest,
        status,
        loading,
        error,
        ready,
        statusText,
        storage,
        total: allTracks.length,
        tracks,
        missing,
        ids,
        listened,
        recent,
        mixes,
        mix,
        playable,
        albumGroups,
        artistGroups,
    };
}
