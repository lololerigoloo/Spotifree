import { useEffect, useRef, useState } from 'react';
import { api } from '../services/libraryApi';

export function useLikes(account, notify, receive) {
    const [liked, setLiked] = useState(account.liked);
    const pending = useRef(new Set());
    const version = useRef(0);
    const username = account.username;
    useEffect(() => {
        const controller = new AbortController();
        async function refresh() {
            if (pending.current.size || document.hidden) return;
            const current = ++version.current;
            try {
                let ids;
                if (account.owner) {
                    try {
                        const old = JSON.parse(localStorage.getItem('spotifree.likes'));
                        if (Array.isArray(old) && old.length)
                            ids = old.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0);
                    } catch {
                        /* Stockage local indisponible. */
                    }
                }
                const data = await request(username, ids ? { importIds: ids } : null, controller.signal);
                receive(data);
                if (ids) localStorage.removeItem('spotifree.likes');
                if (current === version.current)
                    setLiked((old) =>
                        old.length === data.liked.length && old.every((v, i) => v === data.liked[i])
                            ? old
                            : data.liked
                    );
            } catch {
                /* Nouvelle tentative à la prochaine synchronisation. */
            }
        }
        refresh();
        const timer = setInterval(refresh, 5000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            controller.abort();
            clearInterval(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [username, account.owner, receive]);
    async function toggleLike(track) {
        const id = track.id;
        if (pending.current.has(id)) return;
        pending.current.add(id);
        version.current++;
        const add = !liked.includes(id);
        const change = (old, include) =>
            include ? [id, ...old.filter((n) => n !== id)] : old.filter((n) => n !== id);
        setLiked((old) => change(old, add));
        try {
            await request(username, { id, liked: add });
        } catch {
            setLiked((old) => change(old, !add));
            notify('Favori non enregistré. Vérifie ta connexion.');
        } finally {
            pending.current.delete(id);
        }
    }
    return { liked, toggleLike };
}

async function request(username, body, signal) {
    const response = await fetch(api + (body ? '/account/likes' : '/account'), {
        method: body ? 'PUT' : 'GET',
        credentials: 'include',
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
        headers: { 'Content-Type': 'application/json', 'X-Account': encodeURIComponent(username) },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401) window.location.reload();
    if (!response.ok) throw Error();
    return response.json();
}
