import { House, Search, Plus, Library } from 'lucide-react';

const items = [
    ['home', 'Accueil', House],
    ['search', 'Recherche', Search],
    ['library', 'Bibliothèque', Library],
    ['create', 'Créer', Plus],
];
export function MobileNav({ navigation: { page, visit, setDrawer, drawer, create, openSearch } }) {
    function navigate(id) {
        if (id === 'library') return setDrawer(true);
        if (id === 'create') return create();
        if (id === 'search') return openSearch();
        visit(id);
    }
    return (
        <nav className="mobile-nav" aria-label="Navigation mobile">
            {items.map(([id, title, Icon]) => (
                <button
                    key={id}
                    aria-current={(drawer ? id === 'library' : page === id) ? 'page' : undefined}
                    onClick={() => navigate(id)}
                >
                    <Icon
                        aria-hidden="true"
                        fill={id === 'home' && page === 'home' ? 'currentColor' : 'none'}
                    />
                    {title}
                </button>
            ))}
        </nav>
    );
}
