import { usePlaying } from '../../hooks/usePlaying';
import { AudioLines, Clock3, Ellipsis, Pause, Play } from 'lucide-react';
import { Cover, IconButton, Like } from '../shared/Controls';
import { time } from '../../utils/music';

export function SongTable({ rows, offset, page, player, likes, play, menu, visit }) {
    const isPlaying = usePlaying(player);
    return (
        <div className="table">
            <div className="track-row labels">
                <span>#</span>
                <span>Titre</span>
                <span>Album</span>
                <span>{page === 'history' ? 'Écouté le' : 'Ajouté le'}</span>
                <span />
                <Clock3 />
                <span />
            </div>
            {rows.map((track, i) => {
                const selected = track.id === player.track?.id;
                const active = selected && isPlaying;
                return (
                    <div
                        className={'track-row song' + (selected ? ' selected' : '')}
                        key={track.id + '-' + i}
                        onDoubleClick={(e) => {
                            if (!e.target.closest('button')) play(track);
                        }}
                    >
                        <button
                            className="number"
                            onClick={() => play(track)}
                            aria-label={(active ? 'Pause ' : 'Lire ') + track.title}
                        >
                            <span>{active ? <AudioLines /> : offset + i + 1}</span>
                            {active ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
                        </button>
                        <button className="track-name" onClick={() => play(track)}>
                            <Cover track={track} />
                            <span className="song-label">
                                <strong>{track.title}</strong>
                                <span>{track.artist}</span>
                            </span>
                        </button>
                        <button className="album-link" onClick={() => visit('album', String(track.album_id))}>
                            {track.album}
                        </button>
                        <div className="added">
                            {new Date(track.played_at || track.created_at).toLocaleDateString('fr-CA', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                            })}
                        </div>
                        <Like track={track} {...likes} />
                        <span className="length">{time(track.duration / 1000)}</span>
                        <IconButton label={'Options de ' + track.title} onClick={() => menu(track)}>
                            <Ellipsis />
                        </IconButton>
                    </div>
                );
            })}
        </div>
    );
}
