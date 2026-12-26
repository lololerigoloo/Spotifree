import { prepareInstalledAudio, isAppleMobile } from '../services/installedAudio';
import { createPlayback } from '../services/playback';
import { showTrack, connectControls } from '../services/lockScreen';
import { djLibrary, djOrder } from '../utils/dj';
import { AudioCache, neighbors } from '../services/audioCache';
import { useEffect, useRef, useState } from 'react';
import { media } from '../services/libraryApi';
import { useSaved } from './useSaved';

function shuffled(list) {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[j], result[i]] = [result[i], result[j]];
    }
    return result;
}

export default function usePlayer(initial, onListen, notify, onSkip, signals) {
    const [cache] = useState(() => new AudioCache());
    const audio = useRef(null);
    const [queue, setQueue] = useState([]);
    const [dj, setDj] = useState(null);
    const [index, setIndex] = useState(0);
    const [playback] = useState(createPlayback);
    const [repeat, setRepeat] = useState(0);
    const [shuffle, setShuffle] = useState(false);
    const [volume, setVolume] = useSaved('volume', 0.75);
    const [muted, setMuted] = useState(false);
    const [loaded, setLoaded] = useState(0);
    const original = useRef([]);
    const counted = useRef(false);
    const current = queue[index] || initial[0];
    const list = queue.length ? queue : initial;

    useEffect(() => {
        const element = audio.current;
        const prepare = () => void cache.prepare(neighbors(queue, index, repeat).map(media));
        if (!element.paused && element.readyState >= 3) prepare();
        else element.addEventListener('playing', prepare, { once: true });
        return () => element.removeEventListener('playing', prepare);
    }, [cache, queue, index, repeat]);
    useEffect(() => () => cache.dispose(), [cache]);
    useEffect(() => {
        const handoff = () => {
            if (document.hidden && isAppleMobile()) playback.cancel();
            if (audio.current) playback.sync(audio.current);
        };
        document.addEventListener('visibilitychange', handoff);
        return () => {
            document.removeEventListener('visibilitychange', handoff);
            playback.cancel();
        };
    }, [playback]);
    function resume() {
        prepareInstalledAudio();
        playback.resume(audio.current, () => notify('Lecture impossible. Vérifie le fichier et le serveur.'));
    }

    function restartAudio() {
        const element = audio.current;
        if (!element.src) return toggle();
        const position = element.currentTime;
        playback.cancel();
        element.load();
        element.currentTime = position;
        resume();
    }

    function select(order, position, ended = false) {
        if (!order[position]) return;
        if (
            !ended &&
            counted.current &&
            current &&
            order[position].id !== current.id &&
            !audio.current.ended &&
            audio.current.currentTime < 30
        )
            onSkip(current);
        setQueue(order);
        setIndex(position);
        setLoaded(0);
        counted.current = false;
        const element = audio.current;
        element.src = cache.source(media(order[position].audio_url));
        element.volume = volume;
        element.muted = muted;
        resume();
    }

    function start(tracks, first, random = shuffle) {
        const available = tracks.filter((track) => track.audio_url);
        if (!available.length || (first && !first.audio_url)) {
            return notify('Aucun fichier audio disponible pour cette sélection.');
        }
        setDj(null);
        original.current = available;
        setShuffle(random);
        const position = Math.max(0, available.indexOf(first));
        if (!random) return select(available, position);
        if (!first) return select(shuffled(available), 0);
        select([first, ...shuffled(available.filter((_, i) => i !== position))], 0);
    }

    function startDj(tracks, request) {
        if (!tracks.length) return;
        setDj({ request, tracks });
        setRepeat(0);
        setShuffle(false);
        original.current = tracks;
        select(tracks, 0);
    }

    function toggle() {
        if (!current) return;
        if (!audio.current.src) return start(list, current);
        if (audio.current.paused) resume();
        else playback.pause(audio.current);
    }

    function next(ended = false) {
        if (!list.length) return;
        if (ended && repeat === 2) {
            counted.current = false;
            audio.current.currentTime = 0;
            return resume();
        }
        if (dj && !repeat && index === list.length - 1 && dj.tracks.length > 1) {
            // Le carrousel et le cache ont déjà préparé le premier titre de la file.
            const first = list[0];
            const rows = djLibrary(
                dj.tracks.filter((t) => t.id !== first.id),
                {},
                signals
            );
            const order = [first, ...djOrder(rows, current.id)];
            original.current = order;
            return select(order, 0, ended);
        }
        if (ended && !repeat && index === list.length - 1) {
            audio.current.currentTime = 0;
            return playback.sync(audio.current);
        }
        select(list, (index + 1) % list.length, ended);
    }

    function previousTrack() {
        if (list.length) select(list, (index + list.length - 1) % list.length);
    }

    function previous() {
        if (!list.length) return;
        if (audio.current.currentTime > 3) audio.current.currentTime = 0;
        else previousTrack();
    }

    function changeShuffle() {
        setDj(null);
        if (!current) return;
        if (!shuffle) {
            original.current = list;
            setQueue([...list.slice(0, index + 1), ...shuffled(list.slice(index + 1))]);
        } else if (original.current.length) {
            setQueue(original.current);
            setIndex(Math.max(0, original.current.indexOf(current)));
        }
        setShuffle(!shuffle);
    }

    function enqueue(track) {
        if (!track.audio_url) return;
        const rest = list.filter((t, i) => i <= index || t.id !== track.id);
        rest.splice(index + 1, 0, track);
        setQueue(rest);
        original.current = rest;
        notify('Ajouté juste après le titre en cours');
    }

    function seek(value) {
        if (!current) return;
        if (!audio.current.src) {
            audio.current.src = media(current.audio_url);
            setQueue(list);
        }
        audio.current.currentTime = Number(value);
    }

    function adjustVolume(value) {
        setVolume(value);
        setMuted(false);
        audio.current.volume = value;
        audio.current.muted = false;
    }

    useEffect(() => {
        function key(event) {
            if (event.target.closest('input, textarea, select, button, a, [contenteditable]') || event.altKey)
                return;
            if (event.code === 'Space') {
                event.preventDefault();
                toggle();
            }
            if (event.code === 'ArrowRight')
                seek(Math.min(audio.current.duration || 0, audio.current.currentTime + 10));
            if (event.code === 'ArrowLeft') seek(Math.max(0, audio.current.currentTime - 10));
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    });

    const activeTrack = queue[index];
    useEffect(() => {
        if (!activeTrack) return;
        const oldTitle = document.title;
        const element = audio.current;
        const label = [activeTrack.title, activeTrack.artist].filter(Boolean).join(' — ');
        document.title = label + ' · Spotifree';
        element.title = label;
        const clear =
            navigator.mediaSession && typeof MediaMetadata !== 'undefined'
                ? showTrack(
                      navigator.mediaSession,
                      activeTrack,
                      media(activeTrack.cover_url),
                      undefined,
                      element
                  )
                : null;
        return () => {
            clear?.();
            document.title = oldTitle;
            element.removeAttribute('title');
        };
    }, [activeTrack]);

    useEffect(() => {
        if (!activeTrack || !navigator.mediaSession?.setActionHandler) return;
        const element = audio.current;
        return connectControls(navigator.mediaSession, element, {
            play: resume,
            pause: () => playback.pause(element),
            nexttrack: () => next(),
            previoustrack: previousTrack,
            seekto: ({ seekTime }) => {
                if (Number.isFinite(seekTime) && Number.isFinite(element.duration))
                    seek(Math.max(0, Math.min(seekTime, element.duration)));
            },
        });
    }, [activeTrack, queue, repeat, index, volume, muted, dj, signals]);

    return {
        audio,
        list,
        track: current,
        index,
        playback,
        shuffle,
        repeat,
        volume: muted ? 0 : volume,
        duration: loaded || (current?.duration || 0) / 1000,
        start,
        dj,
        startDj,
        original,
        restore(saved) {
            const element = audio.current;
            if (!saved || !element.paused) return;
            const track = saved.queue[saved.index];
            if (!element.src || current?.id !== track.id) {
                counted.current = false;
                setLoaded(0);
                element.src = cache.source(media(track.audio_url));
                element.volume = volume;
                element.muted = muted;
            }
            element.currentTime = saved.position;
            setQueue(saved.queue);
            setIndex(saved.index);
            original.current = saved.original.length ? saved.original : saved.queue;
            setDj(saved.dj === null ? null : { request: saved.dj, tracks: saved.queue });
            setShuffle(saved.shuffle);
            setRepeat(saved.repeat);
        },
        toggle,
        restartAudio,
        next,
        previous,
        previousTrack,
        select,
        enqueue,
        seek,
        adjustVolume,
        changeShuffle,
        playTrack(tracks, track) {
            if (track.id === current?.id && audio.current?.src) return toggle();
            start(tracks, track);
        },
        changeRepeat: () => setRepeat((repeat + 1) % 3),
        mute: () => {
            if (!volume) return adjustVolume(0.75);
            audio.current.muted = !muted;
            setMuted(!muted);
        },
        events: {
            onLoadedMetadata: (e) => setLoaded(e.currentTarget.duration),
            onPlay: (e) => playback.sync(e.currentTarget),
            onPlaying: (e) => {
                playback.sync(e.currentTarget);
                if (e.currentTarget.paused) return;
                if (!counted.current) onListen(current);
                counted.current = true;
            },
            onPause: (e) => playback.sync(e.currentTarget),
            onEnded: () => next(true),
            onError: () => {
                playback.sync(audio.current);
                notify('Ce fichier est indisponible. Essaie un autre titre.');
            },
        },
    };
}
