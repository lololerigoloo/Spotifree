import { useEffect } from 'react';
import { api } from '../services/libraryApi';
import { useSaved } from './useSaved';

export function useProfile() {
    const [details, setDetails] = useSaved('details', true);
    const [liked, setLiked] = useSaved('likes', []);
    const [playlists, setPlaylists] = useSaved('playlists', []);
    const [localHistory, setLocalHistory] = useSaved('recent', []);
    const [name, setName] = useSaved('name', 'Mon profil');

    const [skipped, setSkipped] = useSaved('skipped', []);
    useEffect(() => {
        const controller = new AbortController();
        const sync = () =>
            fetch(api + '/crawler/signals', {
                method: 'POST',
                signal: controller.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ liked, recent: localHistory.map((h) => h.id), skipped }),
            }).catch(() => {});
        const timer = setTimeout(sync, 500);
        window.addEventListener('online', sync);
        return () => {
            clearTimeout(timer);
            controller.abort();
            window.removeEventListener('online', sync);
        };
    }, [liked, localHistory, skipped]);
    const likes = {
        liked,
        toggleLike(t) {
            setLiked((old) => (old.includes(t.id) ? old.filter((id) => id !== t.id) : [t.id, ...old]));
        },
    };

    function recordListen(track) {
        if (track)
            setLocalHistory((old) =>
                old[0]?.id === track.id && Date.now() - Date.parse(old[0].date) < 30000
                    ? old
                    : [{ id: track.id, date: new Date().toISOString() }, ...old].slice(0, 200)
            );
    }

    function createPlaylist(name, ids) {
        const id = crypto.randomUUID();
        setPlaylists((old) => [{ id, name, ids }, ...old]);
        return id;
    }

    function update(id, transform) {
        setPlaylists((old) => old.map((p) => (p.id === id ? transform(p) : p)));
    }

    return {
        name,
        setName,
        details,
        setDetails,
        likes,
        localHistory,
        recordListen,
        recordSkip: (track) => setSkipped((old) => [track.id, ...old].slice(0, 100)),
        playlists,
        createPlaylist,
        renamePlaylist: (id, name) => update(id, (p) => ({ ...p, name })),
        deletePlaylist: (id) => setPlaylists((old) => old.filter((p) => p.id !== id)),
        addTrack: (id, trackId) => update(id, (p) => ({ ...p, ids: [...new Set([...p.ids, trackId])] })),
        removeTrack: (id, trackId) =>
            update(id, (p) => ({ ...p, ids: p.ids.filter((item) => item !== trackId) })),
    };
}
