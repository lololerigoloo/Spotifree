import { usePlaying } from '../../hooks/usePlaying';
import { Ellipsis, Pause, Play } from 'lucide-react';
import { Cover, IconButton } from '../shared/Controls';

export function SongCard({ track, play, player, menu, eager }) {
    const playing = usePlaying(player, player.track?.id === track.id);
    return (
        <div className="song-card">
            <button
                className="card-main"
                onClick={() => play(track)}
                title={track.title + ' · ' + track.artist}
            >
                <span className="art">
                    <Cover track={track} eager={eager} />
                    <span className={'card-play' + (playing ? ' visible' : '')}>
                        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
                    </span>
                </span>
                <span className="song-label">
                    <strong className={playing ? 'accent' : ''}>{track.title}</strong>
                    <span>{track.artist}</span>
                </span>
            </button>
            <IconButton className="card-menu" label={'Options de ' + track.title} onClick={() => menu(track)}>
                <Ellipsis />
            </IconButton>
        </div>
    );
}
