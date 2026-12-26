import { LockScreenStatus } from '../player/LockScreenStatus';
import {
    Shuffle,
    Repeat,
    Album,
    ArrowUpRight,
    Heart,
    ListMusic,
    ListPlus,
    Trash2,
    UsersRound,
} from 'lucide-react';
import { Dialog } from '../shared/Controls';

export function SongDialog({ profile, navigation, player }) {
    const { target, close, visit, open, key, page } = navigation;
    const { likes, playlists, removeTrack } = profile;
    const playlist = playlists.find((p) => p.id === key);
    return (
        <Dialog title={target.title} close={close}>
            {target.id === player.track?.id && (
                <>
                    <button className="option" onClick={player.changeShuffle}>
                        <Shuffle />
                        Lecture aléatoire · {player.shuffle ? 'Activée' : 'Désactivée'}
                    </button>
                    <button className="option" onClick={player.changeRepeat}>
                        <Repeat />
                        Répétition · {['Désactivée', 'File', 'Titre'][player.repeat]}
                    </button>
                    <LockScreenStatus restartAudio={player.restartAudio} />
                </>
            )}
            {target.audio_url ? (
                <button
                    className="option"
                    onClick={() => {
                        player.enqueue(target);
                        close();
                    }}
                >
                    <ListMusic />
                    Écouter ensuite
                </button>
            ) : (
                <p>{target.last_error || 'Le fichier audio est en attente de téléchargement.'}</p>
            )}
            <button
                className="option"
                onClick={() => {
                    likes.toggleLike(target);
                    close();
                }}
            >
                <Heart />
                {likes.liked.includes(target.id) ? 'Retirer des titres aimés' : 'Ajouter aux titres aimés'}
            </button>
            <button className="option" onClick={() => open('add')}>
                <ListPlus />
                Ajouter à une playlist
            </button>
            {page === 'playlist' && playlist && (
                <button
                    className="option"
                    onClick={() => {
                        removeTrack(key, target.id);
                        close();
                    }}
                >
                    <Trash2 />
                    Retirer de cette playlist
                </button>
            )}
            <button className="option" onClick={() => visit('album', String(target.album_id))}>
                <Album />
                Voir l’album
            </button>
            <button className="option" onClick={() => visit('artist', target.artist.split(', ')[0])}>
                <UsersRound />
                Voir l’artiste
            </button>
            <a className="option" href={target.spotify_url} target="_blank" rel="noreferrer">
                <ArrowUpRight />
                Ouvrir dans Spotify
            </a>
            {target.source_url && (
                <a className="option" href={target.source_url} target="_blank" rel="noreferrer">
                    <ArrowUpRight />
                    Voir la source audio
                </a>
            )}
        </Dialog>
    );
}
