import { media } from '../../services/libraryApi';
import { flushSync } from 'react-dom';
import { Ellipsis, CirclePlus, CircleCheck } from 'lucide-react';
import { usePlaying } from '../../hooks/usePlaying';
import { useEffect, useEffectEvent, useRef, useLayoutEffect } from 'react';
import { bindPlayerGestures, slideTrack } from '../../services/playerGestures';
import { AudioLines, ChevronDown, ListMusic, Maximize2, Play } from 'lucide-react';
import { Cover, Dialog, IconButton } from '../shared/Controls';
import { Transport, Volume } from './PlaybackControls';

function QueueIcon({ player }) {
    return usePlaying(player) ? <AudioLines /> : <Play />;
}
export function Player({ player: p, likes, panel, open, menu }) {
    const { audio, events, track: t } = p;
    const style = { '--album-color': t?.cover_color || '#384456' };
    const slides = p.list.length > 1 ? [-1, 0, 1] : [0];
    const reserve = useRef(new Map());
    useEffect(() => {
        // Les pochettes plus éloignées restent hors du carrousel.
        const next = new Map();
        const count = p.list.length;
        if (count >= 4) {
            for (const delta of [-2, 2]) {
                const src = media(p.list[(p.index + delta + count) % count]?.cover_url);
                if (!src || next.has(src)) continue;
                const image = reserve.current.get(src) ?? new Image();
                if (!image.src) {
                    image.src = src;
                    image.decode?.().catch(() => {});
                }
                next.set(src, image);
            }
        }
        reserve.current = next;
    }, [p.list, p.index]);
    function carousel(large) {
        return (
            <span className={large ? 'cover-window' : 'mini-window'}>
                <span className="slide-strip">
                    {slides.map((offset) => {
                        const index = p.list.length ? (p.index + offset + p.list.length) % p.list.length : 0;
                        const item = p.list[index];
                        return (
                            <span
                                className="slide-item"
                                aria-hidden={offset !== 0}
                                key={p.list.length > 2 ? index : offset}
                                style={{ left: offset * 100 + '%' }}
                            >
                                <Cover track={item} eager priority />
                                {!large && (
                                    <span className="song-label">
                                        <strong>{item?.title || 'Aucun titre sélectionné'}</strong>
                                        <span>{item?.artist}</span>
                                    </span>
                                )}
                            </span>
                        );
                    })}
                </span>
            </span>
        );
    }
    const liked = likes.liked.includes(t?.id);
    const favorite = t && (
        <IconButton
            label={liked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            active={liked}
            onClick={() => likes.toggleLike(t)}
        >
            {liked ? <CircleCheck /> : <CirclePlus />}
        </IconButton>
    );
    const mini = useRef(null);
    const expanded = useRef(null);
    const swiping = useRef(false);
    const lastIndex = useRef(p.index);
    useLayoutEffect(() => {
        const old = lastIndex.current;
        lastIndex.current = p.index;
        if (swiping.current || panel !== 'large' || old === p.index || p.list.length < 2) return;
        const delta = p.index - old;
        if (Math.abs(delta) !== 1 && Math.abs(delta) !== p.list.length - 1) return;
        const direction = Math.abs(delta) === 1 ? Math.sign(delta) : -Math.sign(delta);
        slideTrack(expanded.current?.querySelector('.slide-strip'), direction);
    }, [panel, p.index, p.list.length]);
    const perform = useEffectEvent((action) => {
        if (action === 'close') open(null);
        else {
            swiping.current = true;
            try {
                flushSync(() => (action === 'next' ? p.next() : p.previousTrack()));
            } finally {
                swiping.current = false;
            }
        }
    });
    const trackId = t?.id;
    useEffect(() => {
        if (trackId == null) return;
        const large = panel === 'large';
        const surface = large ? expanded.current : mini.current;
        if (surface) return bindPlayerGestures(surface, large, perform);
    }, [panel, trackId]);
    const title = (
        <span className="song-label">
            <strong>{t?.title || 'Aucun titre sélectionné'}</strong>
            {t && <span>{t.artist}</span>}
        </span>
    );
    return (
        <>
            <audio ref={audio} {...events} preload="metadata" />
            <footer style={style} className="player" ref={mini}>
                <div className="now">
                    <button
                        disabled={!t}
                        className="now-song"
                        aria-label={t ? 'Agrandir le lecteur · ' + t.title : undefined}
                        onClick={() => open('large')}
                    >
                        {carousel(false)}
                    </button>
                    {favorite}
                </div>
                <Transport player={p} />
                <div className="tools">
                    <IconButton
                        label="File d’attente"
                        active={panel === 'queue'}
                        onClick={() => open('queue')}
                    >
                        <ListMusic />
                    </IconButton>
                    <Volume player={p} />
                    <IconButton label="Agrandir le lecteur" disabled={!t} onClick={() => open('large')}>
                        <Maximize2 />
                    </IconButton>
                </div>
            </footer>
            {panel === 'large' && t && (
                <Dialog
                    title="En écoute"
                    style={style}
                    className="large-player"
                    close={() => open(null)}
                    header={
                        <header>
                            <IconButton label="Réduire le lecteur" onClick={() => open(null)}>
                                <ChevronDown />
                            </IconButton>
                            <h2>
                                {p.dj ? (
                                    <button onClick={() => open('dj')}>
                                        DJ · {p.dj.request || 'Pour moi'}
                                    </button>
                                ) : (
                                    t.album || 'En écoute'
                                )}
                            </h2>
                            <IconButton label="Options du titre" onClick={() => menu(t)}>
                                <Ellipsis />
                            </IconButton>
                        </header>
                    }
                >
                    <div ref={expanded} className="artwork-gestures">
                        {carousel(true)}
                        <div className="large-label">
                            {title}
                            {favorite}
                        </div>
                    </div>
                    <Transport player={p} expanded />
                    <div className="tools">
                        <IconButton label="File d’attente" onClick={() => open('queue')}>
                            <ListMusic />
                        </IconButton>
                    </div>
                </Dialog>
            )}
            {panel === 'queue' && (
                <Dialog title="File d’attente" className="queue" close={() => open(null)}>
                    {!t && <p>Choisis un titre pour commencer.</p>}
                    {p.list.slice(p.index).map((item, i) => (
                        <button
                            key={i}
                            className={'queue-row' + (i === 0 ? ' selected' : '')}
                            onClick={() => (i === 0 ? p.toggle() : p.select(p.list, i + p.index))}
                        >
                            <Cover track={item} />
                            <span className="song-label">
                                <strong>{item.title}</strong>
                                <span>{item.artist}</span>
                            </span>
                            {!i ? <QueueIcon player={p} /> : <Play />}
                        </button>
                    ))}
                </Dialog>
            )}
        </>
    );
}
