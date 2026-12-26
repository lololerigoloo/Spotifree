import { remote } from '../../services/libraryApi';
import { tabs } from '../../config/navigation';
import { ChevronLeft, ChevronRight, Download, House, Menu, PanelRight, Search, X } from 'lucide-react';
import { IconButton } from '../shared/Controls';
import { Storage } from '../storage/Storage';

export function TopBar({ navigation, catalog, profile, showDetails }) {
    const {
        setDrawer,
        visit,
        jump,
        reset,
        canGoBack,
        canGoForward,
        query,
        setQuery,
        search,
        main,
        page,
        open,
    } = navigation;
    const { ready, statusText, storage } = catalog;
    const { name, setDetails, details } = profile;
    const home = page === 'home';
    return (
        <header className={'topbar' + (page === 'search' ? ' searching' : '')}>
            <div className="filters mobile-filters">
                {tabs.map(([id, label]) => (
                    <button key={id} aria-pressed={page === id} onClick={() => visit(id)}>
                        {label}
                    </button>
                ))}
            </div>
            <div className="top-left">
                <IconButton className="hamburger" label="Menu" onClick={() => setDrawer(true)}>
                    <Menu />
                </IconButton>
                <button className="brand" onClick={() => visit('home')}>
                    <img src="/mark.svg" alt="" />
                    Spotifree
                </button>
                <div className="browse">
                    <IconButton
                        label="Retour"
                        disabled={!canGoBack && !query}
                        onClick={() => (query ? reset() : jump(-1))}
                    >
                        <ChevronLeft />
                    </IconButton>
                    <IconButton label="Avancer" disabled={!canGoForward} onClick={() => jump(1)}>
                        <ChevronRight />
                    </IconButton>
                </div>
            </div>
            <div className="find">
                <IconButton label="Accueil" active={home} onClick={() => visit('home')}>
                    <House fill={home ? 'currentColor' : 'none'} />
                </IconButton>
                <label className="search">
                    <Search />
                    <input
                        ref={search}
                        aria-label="Rechercher"
                        placeholder="Que souhaites-tu écouter ?"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            main.current?.scrollTo(0, 0);
                        }}
                    />
                    {query ? (
                        <IconButton label="Effacer la recherche" onClick={() => setQuery('')}>
                            <X />
                        </IconButton>
                    ) : (
                        <kbd>Ctrl K</kbd>
                    )}
                </label>
            </div>
            <div className="account">
                {!remote && profile.account.owner && (
                    <button
                        className="storage-link"
                        aria-label="Téléchargements et stockage"
                        title="Téléchargements et stockage"
                        aria-current={page === 'recovery' ? 'page' : undefined}
                        onClick={() => visit('recovery')}
                    >
                        <Storage storage={storage} compact />
                        <Download />
                    </button>
                )}
                <IconButton
                    className="details-toggle"
                    label="Panneau de lecture"
                    active={!!showDetails}
                    onClick={() => setDetails(!details)}
                >
                    <PanelRight />
                </IconButton>
                <button
                    className="avatar"
                    aria-label="Mon profil"
                    title={statusText}
                    onClick={() => open('settings')}
                >
                    {name[0].toUpperCase()}
                    <i className={ready ? 'online' : ''} />
                </button>
            </div>
        </header>
    );
}
