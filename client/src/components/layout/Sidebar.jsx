import { remote } from '../../services/libraryApi';
import { Download, Heart, History, Library, Music2, PanelLeftClose, Plus, Settings2 } from 'lucide-react';
import { mainNav, libraryNav } from '../../config/navigation';
import { Cover, IconButton } from '../shared/Controls';

export function Sidebar({ navigation, catalog, playlists, profile }) {
    const { drawer, setDrawer, open, page, key, visit, create } = navigation;
    const { tracks, recent, mixes, ids } = catalog;
    function links(items) {
        return items.map(([id, label, Icon]) => (
            <button
                key={id}
                className={page === id ? 'selected' : ''}
                aria-current={page === id ? 'page' : undefined}
                onClick={() => visit(id)}
            >
                <Icon fill={page === id && id === 'home' ? 'currentColor' : 'none'} />
                {label}
            </button>
        ));
    }
    return (
        <>
            {drawer && (
                <button className="scrim" aria-label="Fermer le menu" onClick={() => setDrawer(false)} />
            )}
            <aside className={drawer ? 'open' : ''}>
                <header>
                    <IconButton
                        label={drawer ? 'Réduire la bibliothèque' : 'Ouvrir la bibliothèque'}
                        onClick={() => setDrawer(!drawer)}
                    >
                        {drawer ? <PanelLeftClose /> : <Library />}
                    </IconButton>
                    {drawer && <strong>Bibliothèque</strong>}
                    <IconButton className="add-list" label="Créer une playlist" onClick={() => create()}>
                        <Plus />
                    </IconButton>
                </header>
                <div className="side-content">
                    {drawer ? (
                        <nav>
                            {links([
                                ...mainNav,
                                ...libraryNav,
                                ...(remote || !profile.account.owner
                                    ? []
                                    : [['recovery', 'Téléchargements', Download]]),
                            ])}
                        </nav>
                    ) : (
                        <nav className="rail">
                            <button
                                title="Titres aimés"
                                aria-label="Titres aimés"
                                onClick={() => visit('liked')}
                            >
                                <span className="love-art">
                                    <Heart fill="white" />
                                </span>
                            </button>
                            <button
                                title="Historique"
                                aria-label="Historique"
                                onClick={() => visit('history')}
                            >
                                <History />
                            </button>
                            <button
                                title="Tous les titres"
                                aria-label="Tous les titres"
                                onClick={() => visit('tracks')}
                            >
                                <Music2 />
                            </button>
                        </nav>
                    )}
                    {drawer && <div className="side-title">Playlists</div>}
                    <nav className="playlists">
                        {playlists.map((p) => (
                            <button
                                className={page === 'playlist' && key === p.id ? 'selected' : ''}
                                key={p.id}
                                title={p.name}
                                aria-label={p.name}
                                onClick={() => visit('playlist', p.id)}
                            >
                                <Cover track={ids(p.ids)[0]} />
                                {drawer && <span>{p.name}</span>}
                            </button>
                        ))}
                        <button
                            title="Ton mix du jour"
                            aria-label="Ton mix du jour"
                            onClick={() => visit('mix')}
                        >
                            <img className="mix-thumb" src="/mix.webp" alt="" />
                            {drawer && 'Ton mix du jour'}
                        </button>
                        <button title="En boucle" aria-label="En boucle" onClick={() => visit('replay')}>
                            <Cover track={recent[0]} />
                            {drawer && 'En boucle'}
                        </button>
                        <button
                            title="Ajouts récents"
                            aria-label="Ajouts récents"
                            onClick={() => visit('new')}
                        >
                            <Cover track={tracks[0]} />
                            {drawer && 'Ajouts récents'}
                        </button>
                        {!drawer &&
                            mixes.slice(1).map((list, i) => (
                                <button
                                    key={i}
                                    title={list[0].artist}
                                    aria-label={list[0].artist}
                                    onClick={() => visit('artist', list[0].artist.split(', ')[0])}
                                >
                                    <Cover className="round-art" track={list[0]} />
                                </button>
                            ))}
                    </nav>
                </div>
                <button
                    className="side-bottom"
                    title="Paramètres"
                    aria-label="Paramètres"
                    onClick={() => {
                        setDrawer(false);
                        open('settings');
                    }}
                >
                    <Settings2 />
                    {drawer && 'Paramètres'}
                </button>
            </aside>
        </>
    );
}
