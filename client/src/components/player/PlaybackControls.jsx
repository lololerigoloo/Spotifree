import { useEffect, useState } from 'react';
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

function Slider({ value, max, change, label }) {
    return (
        <input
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

function Timeline({ player }) {
    const [elapsed, setElapsed] = useState(0);
    const { audio, duration, seek } = player;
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
            <span>{time(elapsed)}</span>
            <Slider label="Position de lecture" value={elapsed} max={duration} change={seek} />
            <span>{time(duration)}</span>
        </div>
    );
}

export function Transport({ player: p }) {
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
                    label={p.playing ? 'Pause' : 'Lecture'}
                    className="primary-play"
                    disabled={!p.track}
                    onClick={p.toggle}
                >
                    {p.playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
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
            <Timeline player={p} />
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
