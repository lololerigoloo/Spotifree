import { useEffect, useEffectEvent, useState, useRef } from 'react';
import { api } from '../services/libraryApi';
import { restoreQueue } from '../services/handoff';

export function useHandoff(player, tracks, username, notify) {
    const [saved, setSaved] = useState(null);
    const { audio, list, index, shuffle, repeat, dj } = player;
    const snapshot = useEffectEvent(() => ({
        queue: list.map((t) => t.id),
        index,
        shuffle,
        repeat,
        dj: dj?.request ?? null,
        original: shuffle ? player.original.current.map((t) => t.id) : [],
        position: audio.current.currentTime,
        playing: !audio.current.paused && !audio.current.ended,
    }));
    const stop = useEffectEvent(() => player.playback.pause(audio.current));
    const warn = useEffectEvent(() => notify('Reprise entre appareils temporairement indisponible.'));
    const channel = useRef(null);
    useEffect(() => {
        const element = audio.current;
        const device = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
            v.toString(16).padStart(2, '0')
        ).join('');
        let owner = false,
            busy = false,
            dirty = false,
            claim = false,
            closed = false,
            failed = false;
        const url = api + '/account/playback';
        const headers = { 'X-Account': encodeURIComponent(username), 'Content-Type': 'application/json' };
        async function sync() {
            if (closed || busy) return;
            busy = true;
            const writing = owner && dirty;
            const taking = writing && claim;
            if (writing) {
                dirty = false;
                claim = false;
            }
            try {
                const response = await fetch(url, {
                    credentials: 'include',
                    headers,
                    signal: AbortSignal.timeout(10000),
                    method: writing ? 'PUT' : 'GET',
                    body: writing ? JSON.stringify({ device, claim: taking, state: snapshot() }) : undefined,
                    keepalive: writing && document.hidden && element.paused && snapshot().queue.length < 2000,
                });
                if (closed) return;
                if (writing && response.status === 409) {
                    owner = false;
                    dirty = false;
                    stop();
                } else if (!response.ok) throw Error();
                else if (!writing) {
                    const data = await response.json();
                    if (closed || dirty || claim) return;
                    if (data?.device !== device) {
                        owner = false;
                        setSaved((old) => (old?.saved_at === data?.saved_at ? old : data));
                    }
                }
                failed = false;
            } catch {
                if (writing && !closed) {
                    claim = claim || taking;
                    if (!failed) warn();
                    failed = true;
                }
            } finally {
                busy = false;
                if (dirty && !closed) void sync();
            }
        }
        function save() {
            if (!owner) return;
            dirty = true;
            void sync();
        }
        function play() {
            if (element.paused) return;
            if (!owner) claim = true;
            owner = true;
            setSaved(null);
            save();
        }
        function tick() {
            if (owner && (!element.paused || failed)) save();
            else if (!document.hidden) void sync();
        }
        // Le même serveur diffuse les prises de contrôle entre le PC et le mobile.
        const events =
            typeof EventSource === 'function'
                ? new EventSource(url + '/events', { withCredentials: true })
                : null;
        if (events)
            events.onmessage = (event) => {
                if (closed || event.data === device) return;
                owner = false;
                dirty = false;
                claim = false;
                if (!element.paused) stop();
                void sync();
            };
        channel.current = save;
        const timer = setInterval(tick, 4000);
        element.addEventListener('play', play);
        element.addEventListener('pause', save);
        element.addEventListener('seeked', save);
        document.addEventListener('visibilitychange', tick);
        window.addEventListener('pagehide', save);
        void sync();
        return () => {
            closed = true;
            events?.close();
            clearInterval(timer);
            element.removeEventListener('play', play);
            element.removeEventListener('pause', save);
            element.removeEventListener('seeked', save);
            document.removeEventListener('visibilitychange', tick);
            window.removeEventListener('pagehide', save);
        };
    }, [audio, username, channel]);
    useEffect(() => {
        channel.current?.();
    }, [list, index, shuffle, repeat, dj, channel]);
    const restore = useEffectEvent((data) => player.restore(restoreQueue(data, tracks)));
    useEffect(() => {
        if (saved && tracks.length) restore(saved);
    }, [saved, tracks]);
}
