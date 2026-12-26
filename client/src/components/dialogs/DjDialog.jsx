import { useEffect, useMemo, useState } from 'react';
import { Disc3, Play, RefreshCw, X } from 'lucide-react';
import { libraryApi } from '../../services/libraryApi';
import { djLibrary, djMatches, djOrder, djSuggestions } from '../../utils/dj';
import { Cover, Dialog, IconButton } from '../shared/Controls';

function useGenres() {
    const [index, update] = useState({ genres: {}, pending: null });
    useEffect(() => {
        const controller = new AbortController();
        let timer;
        async function load() {
            try {
                const data = await libraryApi.get('/dj/genres', controller.signal);
                if (controller.signal.aborted) return;
                update(data);
                if (data.pending) timer = setTimeout(load, data.paused ? 60000 : 5000);
            } catch {
                if (!controller.signal.aborted) update((old) => ({ ...old, paused: true }));
            }
        }
        load();
        return () => {
            controller.abort();
            clearTimeout(timer);
        };
    }, []);
    return index;
}

// Même tirage entre deux actualisations des métadonnées.
function seeded(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}
const newSeed = () => Math.floor(Math.random() * 4294967296);

export function DjDialog({ tracks, signals, player, close }) {
    const [request, setRequest] = useState(player.dj?.request || '');
    const [draw, setDraw] = useState(() => ({ seed: newSeed() }));
    const { genres, pending, paused } = useGenres();
    const rows = useMemo(() => djLibrary(tracks, genres, signals), [tracks, genres, signals]);
    const suggestions = useMemo(() => djSuggestions(rows, request), [rows, request]);
    const avoid = draw.request === request ? draw.first : player.dj ? player.track?.id : undefined;
    const mix = useMemo(
        () => djOrder(djMatches(rows, request), avoid, seeded(draw.seed)),
        [rows, request, avoid, draw.seed]
    );

    function launch(event) {
        event.preventDefault();
        if (!mix.length) return;
        player.startDj(mix, request.trim());
        close();
    }

    return (
        <Dialog
            className="dj-dialog"
            title="Mon DJ"
            close={close}
            header={
                <header>
                    <span className="dj-art">
                        <Disc3 />
                    </span>
                    <div>
                        <h2>Mon DJ</h2>
                        <span>Ta bibliothèque en mode mix</span>
                    </div>
                    <IconButton label="Fermer" onClick={close}>
                        <X />
                    </IconButton>
                </header>
            }
        >
            <form onSubmit={launch}>
                <label>
                    Qu’est-ce que tu veux écouter ?
                    <input
                        type="search"
                        value={request}
                        onChange={(e) => setRequest(e.target.value)}
                        maxLength={100}
                        placeholder="Du rock des années 2000…"
                        autoComplete="off"
                    />
                </label>
                <div className="dj-suggestions">
                    {['Pour moi', ...suggestions].map((label) => {
                        const value = label === 'Pour moi' ? '' : label;
                        return (
                            <button
                                type="button"
                                key={label}
                                aria-pressed={request === value}
                                onClick={() => setRequest(value)}
                            >
                                {label}
                            </button>
                        );
                    })}
                </div>
                <div className="dj-preview">
                    <strong aria-live="polite">
                        {mix.length
                            ? 'Ton mix · ' + mix.length + (mix.length === 1 ? ' titre' : ' titres')
                            : 'Aucun titre disponible'}
                    </strong>
                    <IconButton
                        type="button"
                        label="Remélanger"
                        disabled={mix.length < 2}
                        onClick={() => setDraw({ seed: newSeed(), request, first: mix[0].id })}
                    >
                        <RefreshCw />
                    </IconButton>
                </div>
                {mix.slice(0, 3).map((t) => (
                    <div className="dj-track" key={t.id}>
                        <Cover track={t} eager />
                        <span className="song-label">
                            <strong>{t.title}</strong>
                            <span>{t.artist}</span>
                        </span>
                    </div>
                ))}
                {!mix.length && <p>Essaie un autre genre, une décennie ou un artiste de ta bibliothèque.</p>}
                {paused ? (
                    <small>Genres hors ligne. Les styles déjà enregistrés restent disponibles.</small>
                ) : (
                    pending !== 0 && (
                        <small>
                            {pending === null
                                ? 'Chargement des genres…'
                                : 'Genres en cours d’identification · ' +
                                  pending +
                                  ' artiste' +
                                  (pending > 1 ? 's' : '') +
                                  ' à vérifier'}
                        </small>
                    )
                )}
                <button className="action" disabled={!mix.length} type="submit">
                    <Play fill="currentColor" />
                    {player.dj ? 'Changer de mix' : 'Lancer le DJ'}
                </button>
            </form>
        </Dialog>
    );
}
