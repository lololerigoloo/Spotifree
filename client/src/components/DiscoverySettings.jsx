import { useState } from 'react';
import { api } from '../services/libraryApi';
export function DiscoverySettings({ options, refresh }) {
    const [prefs, set] = useState(options);
    const [genres, setGenres] = useState(options.genres.join(', '));
    const [message, show] = useState('');
    const [busy, wait] = useState(false);
    function update(changes) {
        set({ ...prefs, ...changes });
        show('');
    }
    async function save() {
        wait(true);
        try {
            const response = await fetch(api + '/crawler/options', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...prefs,
                    genres: genres
                        .split(',')
                        .map((g) => g.trim())
                        .filter(Boolean),
                }),
            });
            if (!response.ok) throw new Error();
            show('Enregistré pour les prochaines recherches.');
            refresh();
        } catch {
            show('Enregistrement impossible. Vérifie les genres et la connexion.');
        } finally {
            wait(false);
        }
    }
    return (
        <details className="discovery-settings">
            <summary>Mes découvertes · {prefs.surprise} % de surprises</summary>
            <p>Répartition des recherches. Les titres trouvés dépendent du catalogue Spotify.</p>
            <label>
                Surprises · {prefs.surprise} %
                <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={prefs.surprise}
                    onChange={(e) =>
                        update({
                            surprise: +e.target.value,
                            similar: Math.min(prefs.similar, 100 - e.target.value),
                        })
                    }
                />
            </label>
            <label>
                Nouveaux artistes de styles proches · {prefs.similar} %
                <input
                    type="range"
                    min="0"
                    max={100 - prefs.surprise}
                    step="5"
                    value={prefs.similar}
                    onChange={(e) => update({ similar: +e.target.value })}
                />
            </label>
            <p>Artistes familiers · {100 - prefs.surprise - prefs.similar} %</p>
            <label>
                Genres préférés (10 maximum, séparés par des virgules)
                <input
                    type="text"
                    placeholder="Automatique, ou ex. pop, rock, house"
                    value={genres}
                    onChange={(e) => {
                        setGenres(e.target.value);
                        show('');
                    }}
                />
            </label>
            <label>
                Influence des favoris · {prefs.likeWeight}/10
                <input
                    type="range"
                    min="0"
                    max="10"
                    value={prefs.likeWeight}
                    onChange={(e) => update({ likeWeight: +e.target.value })}
                />
            </label>
            <label>
                <input
                    type="checkbox"
                    checked={prefs.avoidSkips}
                    onChange={(e) => update({ avoidSkips: e.target.checked })}
                />{' '}
                Proposer moins les artistes passés avant 30 secondes
            </label>
            <p>
                Le crawler utilise ton historique Spotify, les favoris et les écoutes de ce lecteur. Les
                surprises explorent d’autres genres.
            </p>
            <button className="action" disabled={busy} onClick={save}>
                Enregistrer
            </button>
            <p role="status">{message}</p>
        </details>
    );
}
