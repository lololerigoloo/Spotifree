import { ArrowUpRight, Download, Radio, RefreshCw, Sparkles } from 'lucide-react';
import { Dialog } from '../shared/Controls';
import { Storage } from '../storage/Storage';
import { api } from '../../services/libraryApi';

export function SettingsDialog({ catalog, profile, navigation }) {
    const { status, storage, statusText, tracks, total, missing, refresh } = catalog;
    const { name, setName } = profile;
    const { visit, open, close } = navigation;
    return (
        <Dialog title="Paramètres" close={close}>
            <button className="option" onClick={() => visit('crawler')}>
                <Radio />
                Contrôler le crawler
            </button>
            <Storage storage={storage} />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    const value = e.target.elements.nickname.value.trim();
                    if (value) {
                        setName(value);
                        close();
                    }
                }}
            >
                <label>
                    Nom du profil local
                    <input name="nickname" required maxLength={30} defaultValue={name} />
                </label>
                <button className="action">Enregistrer</button>
            </form>
            <h3>
                <Radio /> Spotify · {statusText}
            </h3>
            <p>
                {status?.lastError ||
                    (status?.lastCrawl
                        ? 'Dernière synchronisation à ' +
                          new Date(status.lastCrawl).toLocaleTimeString('fr-CA', {
                              hour: '2-digit',
                              minute: '2-digit',
                          })
                        : 'En attente de synchronisation')}
            </p>
            <p>
                {tracks.length} titres disponibles sur {total}. Les favoris et les playlists sont enregistrés
                dans ce navigateur.
            </p>
            <button className="option" onClick={() => visit('recovery')}>
                <Download />
                Téléchargements ({missing.length})
            </button>
            <button
                className="option"
                onClick={() => {
                    refresh();
                    close();
                }}
            >
                <RefreshCw />
                Actualiser la bibliothèque
            </button>
            <button className="option" onClick={() => open('info')}>
                <Sparkles />
                Comment sont choisis les titres ?
            </button>
            <a className="option" href={api + '/login'} target="_blank" rel="noreferrer">
                <ArrowUpRight />
                Connecter Spotify
            </a>
        </Dialog>
    );
}

export function Explanation() {
    return (
        <div className="explanation">
            <Sparkles />
            <p>
                Quand Spotify est en pause, le crawler explore tes artistes familiers, des artistes de genres
                proches et des styles différents.
            </p>
            <p>
                Les écoutes récentes comptent davantage. Tes favoris et les titres passés rapidement dans
                Spotifree influencent aussi les choix.
            </p>
            <p>
                Dans ton profil, ouvre « Contrôler le crawler » puis « Mes découvertes » pour modifier les
                proportions.
            </p>
        </div>
    );
}
