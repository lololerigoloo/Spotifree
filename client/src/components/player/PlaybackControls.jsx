import { usePlaying } from '../../hooks/usePlaying';
import { useEffect, useState, useRef } from 'react';
import {
    Pause,
    Play,
    Repeat,
    Repeat1,
    Shuffle,
    SkipBack,
    SkipForward,
    Volume1,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { IconButton } from '../shared/Controls';
import { time } from '../../utils/music';

function Slider({ value, max, change, label, ...props }) {
    return (
        <input
            {...props}
            className="range"
            type="range"
            aria-label={label}
            min="0"
            max={max || 1}
            step="any"
            value={Math.min(value, max || 1)}
            onChange={(e) => change(Number(e.target.value))}
            style={{ '--fill': (max ? Math.min(100, (100 * value) / max) : 0) + '%' }}
        />
    );
}

function Timeline({ player, expanded }) {
    const [elapsed, setElapsed] = useState(0);
    const { audio, duration, seek } = player;
    const drag = useRef(null);
    const [preview, setPreview] = useState(null);
    const position = preview ?? elapsed;

    function start(event) {
        if (!event.isPrimary || event.button !== 0 || !(duration > 0)) return;
        const input = event.currentTarget;
        event.preventDefault();
        input.setPointerCapture(event.pointerId);
        const { left, width } = input.getBoundingClientRect();
        drag.current = { id: event.pointerId, left, width, duration };
        move(event);
    }

    function move(event, commit = false) {
        const active = drag.current;
        if (active?.id !== event.pointerId) return;
        const fraction = Math.max(0, Math.min(1, (event.clientX - active.left) / active.width));
        const seconds = fraction * active.duration;
        if (!commit) return setPreview(seconds);
        cancel(event);
        setElapsed(seconds);
        seek(seconds);
    }

    function cancel(event) {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = null;
        setPreview(null);
    }
    const pointerEvents = expanded
        ? {
              onPointerDown: start,
              onPointerMove: move,
              onPointerUp: (event) => move(event, true),
              onPointerCancel: cancel,
              onLostPointerCapture: cancel,
              'aria-valuetext': time(position) + ' sur ' + time(duration),
          }
        : {};
    useEffect(() => {
        const element = audio.current;
        const tick = () => setElapsed(element.currentTime);
        tick();
        element.addEventListener('timeupdate', tick);
        element.addEventListener('emptied', tick);
        return () => {
            element.removeEventListener('timeupdate', tick);
            element.removeEventListener('emptied', tick);
        };
    }, [audio]);
    return (
        <div className="timeline">
            <span>{time(position)}</span>
            <Slider
                label="Position de lecture"
                value={position}
                max={duration}
                change={(value) => {
                    if (!drag.current) seek(value);
                }}
                {...pointerEvents}
            />
            <span>{expanded ? '−' + time(Math.max(0, duration - position)) : time(duration)}</span>
        </div>
    );
}

export function Transport({ player: p, expanded }) {
    const isPlaying = usePlaying(p);
    return (
        <div className="transport">
            <div className="buttons">
                <IconButton label="Lecture aléatoire" active={p.shuffle} onClick={p.changeShuffle}>
                    <Shuffle />
                </IconButton>
                <IconButton label="Précédent" onClick={p.previous}>
                    <SkipBack fill="currentColor" />
                </IconButton>
                <IconButton
                    label={isPlaying ? 'Pause' : 'Lecture'}
                    className="primary-play"
                    disabled={!p.track}
                    onClick={p.toggle}
                >
                    {isPlaying ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
                </IconButton>
                <IconButton label="Suivant" onClick={() => p.next()}>
                    <SkipForward fill="currentColor" />
                </IconButton>
                <IconButton
                    label={
                        ['Activer la répétition', 'Répéter ce titre', 'Désactiver la répétition'][p.repeat]
                    }
                    active={!!p.repeat}
                    onClick={p.changeRepeat}
                >
                    {p.repeat === 2 ? <Repeat1 /> : <Repeat />}
                </IconButton>
            </div>
            <Timeline key={p.track?.id} player={p} expanded={expanded} />
        </div>
    );
}

export function Volume({ player: p }) {
    return (
        <div className="volume">
            <IconButton label={p.volume ? 'Couper le son' : 'Activer le son'} onClick={p.mute}>
                {!p.volume ? <VolumeX /> : p.volume < 0.5 ? <Volume1 /> : <Volume2 />}
            </IconButton>
            <Slider label="Volume" value={p.volume} max={1} change={p.adjustVolume} />
        </div>
    );
}
