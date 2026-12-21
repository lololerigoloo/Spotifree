import { Ellipsis, ListMusic, X } from 'lucide-react';
import { Cover, IconButton, Like } from '../shared/Controls';

export function NowPlaying({ player, visit, likes, open, menu, hide }) {
    const item = player.track;
    if (!item) return null;
    const next = player.list.slice(player.index + 1, player.index + 4);
    return (
        <section className="playing-panel">
            <header>
                <strong>En écoute</strong>
                <IconButton label="Options du titre en cours" onClick={() => menu(item)}>
                    <Ellipsis />
                </IconButton>
                <IconButton label="Masquer le panneau" onClick={hide}>
                    <X />
                </IconButton>
            </header>
            <button className="big-art" onClick={() => open('large')} aria-label="Voir la pochette">
                <Cover track={item} eager />
            </button>
            <div className="playing-title">
                <div>
                    <button className="playing-name" onClick={() => visit('album', String(item.album_id))}>
                        {item.title}
                    </button>
                    <button onClick={() => visit('artist', item.artist.split(', ')[0])}>{item.artist}</button>
                </div>
                <Like track={item} {...likes} />
            </div>
            {next.length > 0 && (
                <div className="playing-box next-box">
                    <header>
                        <strong>À suivre</strong>
                        <IconButton label="Afficher la file" onClick={() => open('queue')}>
                            <ListMusic />
                        </IconButton>
                    </header>
                    {next.map((song, i) => (
                        <button
                            key={i}
                            className="queue-row"
                            onClick={() => player.select(player.list, player.index + i + 1)}
                        >
                            <Cover track={song} />
                            <span className="song-label">
                                <strong>{song.title}</strong>
                                <span>{song.artist}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
            <div className="playing-box credits">
                <header>
                    <strong>À propos du titre</strong>
                </header>
                <button onClick={() => visit('album', String(item.album_id))}>
                    {item.album}
                    <span>Album{item.release_date && ' · ' + item.release_date.slice(0, 4)}</span>
                </button>
                {item.artist.split(', ').map((a, i) => (
                    <button key={a} onClick={() => visit('artist', a)}>
                        {a}
                        <span>{i ? 'Collaboration' : 'Artiste principal'}</span>
                    </button>
                ))}
            </div>
        </section>
    );
}
