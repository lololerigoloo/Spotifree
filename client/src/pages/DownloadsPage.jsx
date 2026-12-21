import { useState } from 'react';
import { FileUp, ExternalLink, RotateCw } from 'lucide-react';
import { clean } from '../utils/music';
import { libraryApi } from '../services/libraryApi';
import { Cover, IconButton } from '../components/shared/Controls';
import { Pages } from '../components/shared/Pages';
import { Storage } from '../components/storage/Storage';

function RecoveryRow({ track, refresh, notify, paused }) {
    const [busy, setBusy] = useState(false);
    const pending = track.download_status !== 'failed';
    async function send(file) {
        if (file && file.size > 40 * 1024 * 1024) return notify('Le fichier dépasse 40 Mo.');
        setBusy(true);
        try {
            const res = await libraryApi.recover(track.id, file);
            if (res.ok) notify(file ? 'MP3 ajouté à la bibliothèque' : 'Nouvelle recherche programmée');
            else if (res.status === 409) notify('Ce titre est déjà en cours de traitement ou disponible.');
            else if (res.status === 507) notify('Espace insuffisant. Téléchargements en pause.');
            else
                notify(
                    file
                        ? 'Import refusé. Vérifie le format MP3 et la durée.'
                        : 'Nouvelle tentative impossible.'
                );
            refresh();
        } catch {
            notify('Impossible de joindre le serveur.');
        } finally {
            setBusy(false);
        }
    }
    return (
        <div className="recovery-row">
            <Cover track={track} />
            <div className="song-label">
                <strong>{track.title}</strong>
                <span>{track.artist}</span>
                <span>
                    {pending
                        ? track.download_status === 'pending'
                            ? 'En attente'
                            : 'En cours'
                        : track.last_error || 'À récupérer'}
                </span>
                {!paused && !pending && track.next_attempt && (
                    <span>
                        Nouvel essai dès le{' '}
                        {new Date(track.next_attempt).toLocaleString('fr-CA', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                        })}
                    </span>
                )}
            </div>
            <IconButton
                disabled={paused || pending || busy}
                label={'Réessayer · ' + track.title}
                onClick={() => send()}
            >
                <RotateCw />
            </IconButton>
            <a
                href={'https://spotify2mp3.com/track/' + encodeURIComponent(track.spotify_id)}
                target="_blank"
                rel="noreferrer"
            >
                Spotify2MP3 <ExternalLink />
            </a>
            <label className="upload">
                <FileUp />
                Importer
                <input
                    type="file"
                    accept=".mp3,audio/mpeg"
                    disabled={paused || busy || track.download_status === 'downloading'}
                    aria-label={'Importer un MP3 pour ' + track.title}
                    onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) send(file);
                        e.target.value = '';
                    }}
                />
            </label>
        </div>
    );
}

export function DownloadsPage({ tracks, refresh, notify, storage }) {
    const [filter, setFilter] = useState('');
    const [status, setStatus] = useState('');
    const term = clean(filter);
    const matching = tracks.filter((t) => clean(t.title + ' ' + t.artist).includes(term));
    const visible = matching.filter((t) => !status || t.download_status === status);
    const states = [
        ['', 'Tous'],
        ['failed', 'En échec'],
        ['downloading', 'En cours'],
        ['pending', 'En attente'],
    ];
    return (
        <section className="recovery">
            <Storage storage={storage} />
            {storage?.paused ? (
                <p>
                    Les morceaux enregistrés restent disponibles. Les téléchargements reprendront au prochain
                    cycle dès que l’espace sera suffisant.
                </p>
            ) : (
                <p>
                    Chaque semaine, Spotifree recherche les titres manquants sur Audius, puis sur hearthis.at
                    si nécessaire. Tu peux aussi relancer la recherche ou importer un MP3 que tu as le droit
                    de copier.
                </p>
            )}
            <input
                type="search"
                aria-label="Filtrer les titres manquants"
                placeholder="Filtrer les titres manquants"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
            />
            <div className="filters" role="group" aria-label="État du téléchargement">
                {states.map(([key, label]) => (
                    <button key={key} aria-pressed={key === status} onClick={() => setStatus(key)}>
                        {label} ·{' '}
                        {key ? matching.filter((t) => t.download_status === key).length : matching.length}
                    </button>
                ))}
            </div>
            <Pages key={status + filter} items={visible}>
                {(rows) =>
                    rows.map((t) => (
                        <RecoveryRow key={t.id} track={t} paused={storage?.paused} {...{ refresh, notify }} />
                    ))
                }
            </Pages>
            {!visible.length && (
                <p>{tracks.length ? 'Aucun titre avec ces filtres.' : 'Tous les titres sont prêts.'}</p>
            )}
        </section>
    );
}
