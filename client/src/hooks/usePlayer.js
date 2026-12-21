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

export default function usePlayer(initial, onListen, notify, onSkip) {
    const audio = useRef(null);
    const [queue, setQueue] = useState([]);
    const [index, setIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [repeat, setRepeat] = useState(0);
    const [shuffle, setShuffle] = useState(false);
    const [volume, setVolume] = useSaved('volume', 0.75);
    const [muted, setMuted] = useState(false);
    const [loaded, setLoaded] = useState(0);
    const original = useRef([]);
    const counted = useRef(false);
    const current = queue[index] || initial[0];
    const list = queue.length ? queue : initial;

    function resume() {
        audio.current.play().catch((error) => {
            if (error.name !== 'AbortError') notify('Lecture impossible. Vérifie le fichier et le serveur.');
        });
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
        element.src = media(order[position].audio_url);
        element.volume = volume;
        element.muted = muted;
        resume();
    }

    function start(tracks, first, random = shuffle) {
        const available = tracks.filter((track) => track.audio_url);
        if (!available.length || (first && !first.audio_url)) {
            return notify('Aucun fichier audio disponible pour cette sélection.');
        }
        original.current = available;
        setShuffle(random);
        const position = Math.max(0, available.indexOf(first));
        if (!random) return select(available, position);
        if (!first) return select(shuffled(available), 0);
        select([first, ...shuffled(available.filter((_, i) => i !== position))], 0);
    }

    function toggle() {
        if (!current) return;
        if (!audio.current.src) return start(list, current);
        if (audio.current.paused) resume();
        else audio.current.pause();
    }

    function next(ended = false) {
        if (!list.length) return;
        if (ended && repeat === 2) {
            counted.current = false;
            audio.current.currentTime = 0;
            return resume();
        }
        if (ended && !repeat && index === list.length - 1) {
            audio.current.currentTime = 0;
            return setPlaying(false);
        }
        select(list, (index + 1) % list.length, ended);
    }

    function previous() {
        if (!list.length) return;
        if (audio.current.currentTime > 3) audio.current.currentTime = 0;
        else select(list, (index + list.length - 1) % list.length);
    }

    function changeShuffle() {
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

    useEffect(() => {
        if (!current || !navigator.mediaSession || !queue.length) return;
        navigator.mediaSession.metadata = new MediaMetadata({
            title: current.title,
            artist: current.artist,
            album: current.album,
            artwork: current.cover_url ? [{ src: media(current.cover_url) }] : [],
        });
        navigator.mediaSession.setActionHandler('nexttrack', () => next());
        navigator.mediaSession.setActionHandler('previoustrack', previous);
    }, [current, queue, repeat, index]);

    return {
        audio,
        list,
        track: current,
        index,
        playing,
        shuffle,
        repeat,
        volume: muted ? 0 : volume,
        duration: loaded || (current?.duration || 0) / 1000,
        start,
        toggle,
        next,
        previous,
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
            onPlay: () => setPlaying(true),
            onPlaying: () => {
                if (!counted.current) onListen(current);
                counted.current = true;
            },
            onPause: () => setPlaying(false),
            onEnded: () => next(true),
            onError: () => {
                setPlaying(false);
                notify('Ce fichier est indisponible. Essaie un autre titre.');
            },
        },
    };
}
