import { useState } from 'react';
import { AlignJustify, LayoutGrid, ArrowDownWideNarrow, Play, Shuffle, Info } from 'lucide-react';
import { IconButton } from '../shared/Controls';
import { Pages } from '../shared/Pages';
import { SongCard } from './SongCard';
import { SongTable } from './SongTable';

function sortedTracks(tracks, sort) {
    if (sort === 'default') return tracks;
    return [...tracks].sort((a, b) => (a[sort] || '').localeCompare(b[sort] || '', 'fr'));
}

export function Songs({ tracks, player, likes, menu, visit, page, empty, info, more, loadMore }) {
    const [sort, setSort] = useState('default');
    const [grid, setGrid] = useState(['tracks', 'discover', 'new'].includes(page));
    const songs = sortedTracks(tracks, sort);
    function play(track) {
        if (!track.audio_url) return menu(track);
        player.playTrack(songs, track);
    }
    const playable = songs.some((t) => t.audio_url);
    return (
        <section className="songs">
            <div className="section-heading list-actions">
                <div className="play-list">
                    <button className="action" disabled={!playable} onClick={() => player.start(songs)}>
                        <Play fill="currentColor" /> Écouter
                    </button>
                    <IconButton
                        label="Mélanger les titres"
                        disabled={!playable}
                        onClick={() => player.start(songs, null, true)}
                    >
                        <Shuffle />
                    </IconButton>
                    {page === 'discover' && (
                        <IconButton label="Comment les titres sont-ils choisis ?" onClick={info}>
                            <Info />
                        </IconButton>
                    )}
                </div>
                <div className="list-controls">
                    <label className="sort">
                        <ArrowDownWideNarrow />
                        <select
                            value={sort}
                            aria-label="Trier ou filtrer les titres"
                            onChange={(e) => setSort(e.target.value)}
                        >
                            <option value="default">
                                {['mix', 'daily', 'playlist', 'history', 'album', 'replay', 'liked'].includes(
                                    page
                                )
                                    ? 'Ordre initial'
                                    : 'Ajouts récents'}
                            </option>
                            <option value="title">Titre de A à Z</option>
                            <option value="artist">Artiste de A à Z</option>
                            <option value="album">Album de A à Z</option>
                        </select>
                    </label>
                    <div className="mode">
                        <IconButton active={!grid} label="Vue liste" onClick={() => setGrid(false)}>
                            <AlignJustify />
                        </IconButton>
                        <IconButton active={grid} label="Vue grille" onClick={() => setGrid(true)}>
                            <LayoutGrid />
                        </IconButton>
                    </div>
                </div>
            </div>
            {!songs.length && !more ? (
                <p className="empty">{empty}</p>
            ) : (
                <Pages items={songs} key={sort} more={more} loadMore={loadMore}>
                    {(rows, offset) =>
                        grid ? (
                            <div className="cards">
                                {rows.map((track, i) => (
                                    <SongCard key={track.id + '-' + i} {...{ track, play, player, menu }} />
                                ))}
                            </div>
                        ) : (
                            <SongTable {...{ rows, offset, page, player, likes, play, menu, visit }} />
                        )
                    }
                </Pages>
            )}
        </section>
    );
}
