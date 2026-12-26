import { useSyncedProfile } from './useSyncedProfile';
import { useLikes } from './useLikes';
import { useEffect } from 'react';
import { api, remote } from '../services/libraryApi';
import { useSaved } from './useSaved';

export function useProfile(account, notify, logout) {
    const { profile, change, receive } = useSyncedProfile(account, notify);
    const likes = useLikes(account, notify, receive);
    const { liked } = likes;
    const [details, setDetails] = useSaved('details', true);
    const { playlists, recent: localHistory, skipped } = profile;
    const name = profile.name || account.username;
    const setName = (name) => change({ type: 'name', name });
    useEffect(() => {
        if (remote || !account.owner) return;
        const controller = new AbortController();
        const sync = () =>
            fetch(api + '/crawler/signals', {
                method: 'POST',
                credentials: 'include',
                signal: controller.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    liked,
                    recent: localHistory.slice(0, 200).map((h) => h.id),
                    skipped: skipped.slice(0, 100),
                }),
            }).catch(() => {});
        const timer = setTimeout(sync, 500);
        window.addEventListener('online', sync);
        return () => {
            clearTimeout(timer);
            controller.abort();
            window.removeEventListener('online', sync);
        };
    }, [liked, localHistory, skipped, account.owner]);
    function recordListen(track) {
        if (
            !track ||
            (localHistory[0]?.id === track.id && Date.now() - Date.parse(localHistory[0].date) < 30000)
        )
            return;
        change({ type: 'listen', id: track.id, date: new Date().toISOString() });
    }

    function createPlaylist(name, ids) {
        const id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');
        change({ type: 'create', id, name, ids });
        return id;
    }

    return {
        account,
        logout,
        name,
        setName,
        details,
        setDetails,
        likes,
        localHistory,
        skipped,
        recordListen,
        recordSkip: (track) =>
            change({
                type: 'skip',
                id: track.id,
                event: crypto.getRandomValues(new Uint32Array(4)).join('-'),
            }),
        playlists,
        createPlaylist,
        renamePlaylist: (id, name) => change({ type: 'rename', id, name }),
        deletePlaylist: (id) => change({ type: 'delete', id }),
        addTrack: (id, track) => change({ type: 'add', id, track }),
        removeTrack: (id, track) => change({ type: 'remove', id, track }),
    };
}
