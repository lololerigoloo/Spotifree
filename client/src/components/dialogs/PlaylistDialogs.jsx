import { CircleCheck, FolderPlus, Library, Pencil, Trash2 } from 'lucide-react';
import { Dialog } from '../shared/Controls';

export function PlaylistDialogs({ navigation, profile, notify }) {
    const { panel, target, close, create, open, key, visit } = navigation;
    const { playlists, createPlaylist, renamePlaylist, deletePlaylist, addTrack } = profile;
    const playlist = playlists.find((p) => p.id === key);

    function add(id) {
        addTrack(id, target.id);
        close();
        notify('Playlist mise à jour');
    }

    function save(event) {
        event.preventDefault();
        const name = event.target.elements.title.value.trim();
        if (!name) return;
        if (panel === 'edit') {
            renamePlaylist(key, name);
            close();
        } else {
            visit('playlist', createPlaylist(name, target));
        }
    }

    if (panel === 'add')
        return (
            <Dialog title="Ajouter à une playlist" close={close}>
                <button className="option" onClick={() => create([target.id])}>
                    <FolderPlus />
                    Nouvelle playlist
                </button>
                {playlists.map((p) => (
                    <button className="option" key={p.id} onClick={() => add(p.id)}>
                        {p.ids.includes(target.id) ? <CircleCheck /> : <Library />}
                        {p.name}
                    </button>
                ))}
            </Dialog>
        );
    if (panel === 'delete' && playlist)
        return (
            <Dialog title="Supprimer la playlist ?" close={close}>
                <p>Les titres de « {playlist.name} » resteront dans ta bibliothèque.</p>
                <button
                    className="action"
                    onClick={() => {
                        deletePlaylist(key);
                        visit('home');
                    }}
                >
                    Supprimer
                </button>
            </Dialog>
        );
    if (panel !== 'create' && !(panel === 'edit' && playlist)) return null;
    return (
        <Dialog title={panel === 'edit' ? 'Modifier la playlist' : 'Créer une playlist'} close={close}>
            <form onSubmit={save}>
                <label>
                    Nom de la playlist
                    <input
                        name="title"
                        required
                        maxLength={70}
                        autoFocus
                        defaultValue={
                            panel === 'edit' ? playlist.name : target.length > 1 ? 'Mon mix du jour' : ''
                        }
                    />
                </label>
                <button className="action">
                    <Pencil />
                    {panel === 'edit' ? 'Enregistrer' : 'Créer'}
                </button>
            </form>
            {panel === 'edit' && (
                <button className="option danger" onClick={() => open('delete')}>
                    <Trash2 />
                    Supprimer la playlist
                </button>
            )}
        </Dialog>
    );
}
