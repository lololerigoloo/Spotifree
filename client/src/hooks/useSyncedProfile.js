import { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../services/libraryApi';
import { applyChange } from '../utils/profile';

const uuid = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');

function initial(account) {
    const prefix = 'spotifree.account.' + encodeURIComponent(account.username) + '.';
    const key = prefix + 'pending';
    const pending = [];
    try {
        pending.push(...JSON.parse(localStorage.getItem(key) || '[]'));
        const id = localStorage.getItem(prefix + 'device') || uuid();
        localStorage.setItem(prefix + 'device', id);
        if (!account.profile.imports.includes(id) && !pending.some((c) => c.type === 'import')) {
            const legacy = account.owner ? 'spotifree.' : prefix;
            const read = (k) => JSON.parse(localStorage.getItem(legacy + k) || 'null');
            pending.unshift({
                type: 'import',
                id,
                name: read('name') || undefined,
                playlists: read('playlists') || [],
                recent: read('recent') || [],
                skipped: read('skipped') || [],
            });
        }
    } catch {
        /* Le profil distant reste utilisable sans stockage local. */
    }
    return { key, pending, base: account };
}

export function useSyncedProfile(account, notify) {
    const [seed] = useState(() => initial(account));
    const sync = useRef(seed);
    const [profile, setProfile] = useState(() => seed.pending.reduce(applyChange, seed.base.profile));
    const wake = useRef(null);
    const receive = useCallback((data) => {
        const state = sync.current;
        if (data.revision <= state.base.revision) return;
        state.base = data;
        setProfile(state.pending.reduce(applyChange, data.profile));
    }, []);
    function save() {
        const state = sync.current;
        try {
            localStorage.setItem(state.key, JSON.stringify(state.pending));
        } catch {
            notify('Stockage local indisponible. Garde la page ouverte pendant la synchronisation.');
        }
    }
    function change(action) {
        sync.current.pending.push(action);
        save();
        setProfile((old) => applyChange(old, action));
        wake.current?.();
    }
    useEffect(() => {
        const state = sync.current;
        let busy = false,
            stopped = false;
        async function flush() {
            if (busy || stopped || !state.pending.length) return;
            busy = true;
            try {
                while (state.pending.length && !stopped) {
                    const batch = state.pending.slice();
                    const { revision, profile } = state.base;
                    const response = await fetch(api + '/account/profile', {
                        method: 'PUT',
                        credentials: 'include',
                        signal: AbortSignal.timeout(15000),
                        headers: {
                            'Content-Type': 'application/json',
                            'X-Account': encodeURIComponent(account.username),
                        },
                        body: JSON.stringify({ revision, profile: batch.reduce(applyChange, profile) }),
                    });
                    if (!response.ok && response.status !== 409) throw Error();
                    const data = await response.json();
                    if (stopped) return;
                    if (response.ok) {
                        state.pending.splice(0, batch.length);
                        try {
                            localStorage.setItem(state.key, JSON.stringify(state.pending));
                        } catch {
                            /* Déjà enregistré sur le serveur. */
                        }
                    }
                    if (data.revision >= state.base.revision) state.base = data;
                    setProfile(state.pending.reduce(applyChange, state.base.profile));
                    state.warned = false;
                }
            } catch {
                if (!stopped && !state.warned)
                    notify('Synchronisation en attente. Nouvelle tentative automatique.');
                state.warned = true;
            } finally {
                busy = false;
            }
        }
        wake.current = flush;
        const timer = setInterval(flush, 5000);
        window.addEventListener('online', flush);
        queueMicrotask(flush);
        return () => {
            stopped = true;
            clearInterval(timer);
            window.removeEventListener('online', flush);
            wake.current = null;
        };
    }, [account.username, notify]);
    return { profile, change, receive };
}
