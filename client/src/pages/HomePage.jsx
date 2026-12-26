import { usePlaying } from '../hooks/usePlaying';
import { useRef } from 'react';
import { Disc3, Search, ChevronLeft, ChevronRight, Heart, Play, Pause } from 'lucide-react';
import { Cover, IconButton } from '../components/shared/Controls';
import { SongCard } from '../components/library/SongCard';
import { MixCards } from '../components/library/MixCards';
import { varied } from '../utils/music';

function Shelf({ title, children, all }) {
    const scroller = useRef(null);
    function slide(direction) {
        const rail = scroller.current;
        rail.scrollBy({ left: direction * rail.clientWidth * 0.86, behavior: 'smooth' });
    }
    return (
        <section className="home-section">
            <div className="section-heading">
                <h2>
                    <button onClick={all}>{title}</button>
                </h2>
                <div className="shelf-actions">
                    <button className="show-all" onClick={all}>
                        Tout afficher
                    </button>
                    <IconButton label={'Précédent · ' + title} onClick={() => slide(-1)}>
                        <ChevronLeft />
                    </IconButton>
                    <IconButton label={'Suivant · ' + title} onClick={() => slide(1)}>
                        <ChevronRight />
                    </IconButton>
                </div>
            </div>
            <div className="shelf" ref={scroller}>
                {children}
            </div>
        </section>
    );
}

function ShortcutIcon({ player, track }) {
    const current = usePlaying(player, player.track?.id === track.id);
    return (
        <span className={'shortcut-play' + (current ? ' active' : '')}>{current ? <Pause /> : <Play />}</span>
    );
}

export function HomePage({ openSearch, tracks, player, recent, visit, name, mixes, menu, open }) {
    const discoveries = varied(tracks.filter((t) => t.discovery));
    const shortcuts = varied([...recent, ...tracks], 5);
    const play = (t, list) => player.playTrack(list, t);
    function row(title, list, route) {
        if (!list.length) return null;
        return (
            <Shelf title={title} all={() => visit(route)}>
                {list.map((t) => (
                    <SongCard key={t.id} track={t} player={player} menu={menu} play={() => play(t, list)} />
                ))}
            </Shelf>
        );
    }
    if (!tracks.length)
        return <p className="empty">Les premiers titres apparaîtront ici dès qu’ils seront prêts.</p>;
    return (
        <>
            <div className="shortcuts">
                <button onClick={() => visit('liked')}>
                    <span className="love-art">
                        <Heart fill="white" />
                    </span>
                    <strong>Titres aimés</strong>
                </button>
                <button onClick={() => open('dj')} className="dj-shortcut">
                    <span className="dj-art">
                        <Disc3 />
                    </span>
                    <strong>{player.dj ? 'Mon DJ · ' + (player.dj.request || 'Pour moi') : 'Mon DJ'}</strong>
                </button>
                <button onClick={() => visit('mix')}>
                    <img src="/mix.webp" alt="" />
                    <strong>Mix du jour</strong>
                </button>
                {shortcuts.map((t) => {
                    return (
                        <button
                            key={t.id}
                            title={t.title + ' · ' + t.artist}
                            onClick={() => play(t, shortcuts)}
                        >
                            <Cover track={t} eager />
                            <strong>{t.title}</strong>
                            <ShortcutIcon player={player} track={t} />
                        </button>
                    );
                })}
            </div>
            <button className="home-search" onClick={openSearch}>
                <Search />
                Que souhaites-tu écouter ?
            </button>
            <Shelf title={'Faits pour ' + name} all={() => visit('mixes')}>
                <MixCards {...{ mixes, visit, player }} />
            </Shelf>
            {row('Écoutés récemment', recent, 'history')}
            {row('Découvertes', discoveries, 'discover')}
            {row('Ajouts récents', tracks.slice(0, 20), 'new')}
        </>
    );
}
