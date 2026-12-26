import { remote } from '../services/libraryApi';
import { Ellipsis, Plus, RefreshCw } from 'lucide-react';
import { labels, tabs } from '../config/navigation';
import { getPageTracks } from '../utils/collections';
import { IconButton } from '../components/shared/Controls';
import { Pages } from '../components/shared/Pages';
import { CollectionGrid, PageHeading } from '../components/library/Collections';
import { MixCards } from '../components/library/MixCards';
import { Songs } from '../components/library/Songs';
import { HomePage } from './HomePage';
import { CrawlerPage } from './CrawlerPage';
import { DownloadsPage } from './DownloadsPage';

export function LibraryPage({ navigation, catalog, profile, player, notify }) {
    const { page, key, query, visit, open, create, menu, main } = navigation;
    const {
        tracks,
        recent,
        missing,
        mixes,
        albumGroups,
        artistGroups,
        error,
        loading,
        more,
        loadMore,
        refresh,
        storage,
    } = catalog;
    const { name, playlists, likes } = profile;
    const { liked } = likes;
    const album = albumGroups.find((a) => a.key === key);
    const artist = artistGroups.find((a) => a.key === key);
    const playlist = playlists.find((p) => p.id === key);
    const collection = getPageTracks(page, catalog, { key, query, liked, album, artist, playlist });
    const title =
        {
            album: album?.name,
            artist: artist?.name,
            playlist: playlist?.name,
            daily: 'Mix du jour ' + String(Number(key) + 1).padStart(2, '0'),
            crawler: 'Crawler Spotify',
            search: query.trim() ? 'Résultats de recherche' : 'Recherche',
        }[page] || labels[page];
    const groups = page === 'albums' ? albumGroups : page === 'artists' ? artistGroups : null;
    const home = page === 'home';
    const empty =
        {
            liked: 'Clique sur un cœur pour retrouver tes titres préférés ici.',
            playlist: 'Utilise le menu d’un titre pour l’ajouter à cette playlist.',
            search: 'Aucun résultat. Essaie un autre titre, artiste ou album.',
            discover: 'Les découvertes apparaîtront après une pause sur Spotify.',
        }[page] || 'Aucun titre pour le moment.';

    function body() {
        if (loading)
            return (
                <div className="empty" role="status">
                    Chargement de la bibliothèque…
                </div>
            );
        if (page === 'crawler') return <CrawlerPage {...{ catalog, visit }} />;
        if (home)
            return (
                <HomePage
                    openSearch={navigation.openSearch}
                    {...{ tracks, recent, mixes, visit, player, name, menu, open }}
                />
            );
        if (page === 'mixes')
            return (
                <div className="cards">
                    <MixCards {...{ mixes, visit, player }} />
                </div>
            );
        if (page === 'recovery') return <DownloadsPage tracks={missing} {...{ refresh, notify, storage }} />;
        if (groups)
            return (
                <Pages key={page} items={groups}>
                    {(items) => <CollectionGrid groups={items} artists={page === 'artists'} visit={visit} />}
                </Pages>
            );
        return (
            <Songs
                key={page + key + query}
                tracks={collection}
                {...{ player, likes, menu, visit, page, empty, loadMore }}
                more={page === 'history' && more}
                info={() => open('info')}
            />
        );
    }

    return (
        <main ref={main} className={home ? 'home' : ''}>
            <div className="content">
                {error && (
                    <div className="warning">
                        Serveur indisponible. Vérifie que le backend est démarré.
                        <button onClick={refresh}>
                            <RefreshCw /> Réessayer
                        </button>
                    </div>
                )}
                {!remote && profile.account.owner && storage?.paused && page !== 'recovery' && (
                    <div className="warning" role="status">
                        Téléchargements en pause.
                        <button onClick={() => visit('recovery')}>Voir le stockage</button>
                    </div>
                )}
                <div className="filters">
                    {tabs.map(([id, label]) => (
                        <button key={id} aria-pressed={page === id} onClick={() => visit(id)}>
                            {label}
                        </button>
                    ))}
                </div>
                {!home && (
                    <PageHeading
                        name={title || 'Collection'}
                        isArtist={page === 'artist'}
                        track={['album', 'artist', 'playlist', 'daily'].includes(page) && collection[0]}
                        subtitle={
                            groups || page === 'mixes' || page === 'crawler'
                                ? null
                                : (page === 'album' ? (collection[0]?.album_artist || '') + ' · ' : '') +
                                  collection.length +
                                  (collection.length > 1 ? ' titres' : ' titre')
                        }
                    >
                        {page === 'playlist' && playlist && (
                            <IconButton label="Modifier la playlist" onClick={() => open('edit')}>
                                <Ellipsis />
                            </IconButton>
                        )}
                        {['mix', 'daily'].includes(page) && (
                            <IconButton
                                label="Enregistrer le mix dans une playlist"
                                onClick={() => create(collection.map((t) => t.id))}
                            >
                                <Plus />
                            </IconButton>
                        )}
                    </PageHeading>
                )}
                {body()}
            </div>
        </main>
    );
}
