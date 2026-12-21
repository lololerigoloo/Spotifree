import { AudioLines, ChevronDown, ListMusic, Maximize2, Play } from 'lucide-react';
import { Cover, Dialog, IconButton, Like } from '../shared/Controls';
import { Transport, Volume } from './PlaybackControls';

export function Player({ player: p, likes, panel, open }) {
    const { audio, events, track: t } = p;
    const title = (
        <span className="song-label">
            <strong>{t?.title || 'Aucun titre sélectionné'}</strong>
            {t && <span>{t.artist}</span>}
        </span>
    );
    return (
        <>
            <audio ref={audio} {...events} preload="metadata" />
            <footer className="player">
                <div className="now">
                    <button disabled={!t} className="now-song" onClick={() => open('large')}>
                        <Cover track={t} eager />
                        {title}
                    </button>
                    {t && <Like track={t} {...likes} />}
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
                <Dialog title="En écoute" className="large-player" close={() => open(null)}>
                    <Cover track={t} eager />
                    <div className="large-label">
                        {title}
                        <Like track={t} {...likes} />
                    </div>
                    <Transport player={p} />
                    <div className="tools">
                        <Volume player={p} />
                        <IconButton label="File d’attente" onClick={() => open('queue')}>
                            <ListMusic />
                        </IconButton>
                        <IconButton label="Réduire" onClick={() => open(null)}>
                            <ChevronDown />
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
                            {!i && p.playing ? <AudioLines /> : <Play />}
                        </button>
                    ))}
                </Dialog>
            )}
        </>
    );
}
