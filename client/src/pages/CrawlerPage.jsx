import { DiscoverySettings } from '../components/DiscoverySettings';
import { useState } from 'react';
import { Radio, Search, Download, ExternalLink } from 'lucide-react';
import { libraryApi } from '../services/libraryApi';
import { Cover } from '../components/shared/Controls';
import { time } from '../utils/music';
import '../styles/crawler.css';

export function CrawlerPage({ catalog, visit }) {
    const { status, refresh, tracks, missing, storage } = catalog;
    const [results, setResults] = useState([]);
    const [busy, setBusy] = useState('');
    const [message, setMessage] = useState('');
    const [queued, setQueued] = useState([]);
    const running = status?.running;
    async function run(action, query) {
        setBusy(action);
        setMessage('');
        try {
            if (action === 'search') {
                setResults([]);
                const songs = await libraryApi.crawler('search?q=' + encodeURIComponent(query), 'GET');
                setResults(songs);
                if (!songs.length) setMessage('Aucun titre trouvé sur Spotify.');
            } else {
                const result = await libraryApi.crawler(action);
                if (action.startsWith('download/')) {
                    setQueued((old) => [...old, action.split('/')[1]]);
                    setMessage(
                        result.queued
                            ? 'Titre ajouté aux téléchargements.'
                            : 'Titre déjà disponible ou en cours.'
                    );
                } else setMessage(result.message || 'Synchronisation terminée.');
            }
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy('');
            if (action !== 'search') refresh();
        }
    }
    return (
        <section className="crawler">
            <div className="crawler-state">
                <div>
                    <strong>
                        <Radio /> {running ? 'Actif · toutes les 5 min' : 'Automatisation en pause'}
                    </strong>
                    <p>
                        {status?.crawling
                            ? 'Synchronisation en cours…'
                            : status?.lastCrawl
                              ? 'Dernière synchronisation à ' +
                                new Date(status.lastCrawl).toLocaleTimeString('fr-CA')
                              : 'Aucune synchronisation récente'}
                    </p>
                </div>
                <button
                    className="action"
                    disabled={!!busy || !status}
                    onClick={() => run(running ? 'stop' : 'start')}
                >
                    {busy === 'stop' ? 'Arrêt…' : running ? 'Mettre en pause' : 'Démarrer'}
                </button>
                {!running && (
                    <button disabled={!!busy || status?.crawling} onClick={() => run('crawl')}>
                        Synchroniser une fois
                    </button>
                )}
            </div>
            {status?.lastError && <p>{status.lastError}</p>}
            <button className="crawler-link" onClick={() => visit('recovery')}>
                <Download /> Voir les téléchargements ({missing.length})
            </button>
            {status?.preferences && <DiscoverySettings options={status.preferences} refresh={refresh} />}
            <h2>Rechercher sur Spotify</h2>
            <p>
                Spotify fournit les titres et les pochettes. Spotifree cherche une version audio sur ses
                autres sources. La version peut différer ou être indisponible.
            </p>
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    const query = event.currentTarget.elements.term.value.trim();
                    if (query && !busy) run('search', query);
                }}
            >
                <Search />
                <input
                    name="term"
                    type="search"
                    aria-label="Rechercher sur Spotify"
                    placeholder="Titre ou artiste"
                    required
                    maxLength={150}
                />
                <button disabled={!!busy} className="action">
                    {busy === 'search' ? 'Recherche…' : 'Rechercher'}
                </button>
            </form>
            <p role="status">{message}</p>
            {results.map((song) => {
                const id = song.spotify_id;
                const existing = missing.find((t) => t.spotify_id === id);
                const available = tracks.some((t) => t.spotify_id === id);
                const pending = existing
                    ? existing.download_status !== 'failed' && !existing.discovery
                    : queued.includes(id);
                return (
                    <div className="crawler-song" key={id}>
                        <Cover track={song} />
                        <div className="song-label">
                            <strong>{song.title}</strong>
                            <span>
                                {song.artist} · {song.album} · {time(song.duration / 1000)}
                            </span>
                        </div>
                        <a
                            href={'https://open.spotify.com/track/' + id}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={'Ouvrir dans Spotify · ' + song.title}
                        >
                            <ExternalLink />
                        </a>
                        <button
                            disabled={available || !!busy || storage?.paused}
                            onClick={() => (pending ? visit('recovery') : run('download/' + id))}
                        >
                            {available
                                ? 'Disponible'
                                : busy === 'download/' + id
                                  ? 'Ajout…'
                                  : pending
                                    ? 'Voir la file'
                                    : existing?.download_status === 'failed'
                                      ? 'Réessayer'
                                      : 'Télécharger'}
                        </button>
                    </div>
                );
            })}
        </section>
    );
}
