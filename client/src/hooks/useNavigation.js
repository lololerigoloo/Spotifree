import { flushSync } from 'react-dom';
import { useEffect, useRef, useState } from 'react';

export function useNavigation() {
    const [panel, open] = useState(null);
    const [target, setTarget] = useState(null);
    const [query, setQuery] = useState('');
    const [drawer, setDrawer] = useState(false);
    const [nav, setNav] = useState({ stack: [['home']], index: 0 });
    const search = useRef(null);
    const main = useRef(null);
    const [route, key] = nav.stack[nav.index];
    const page = query.trim() ? 'search' : route;

    function reset() {
        setDrawer(false);
        setQuery('');
        open(null);
        main.current?.scrollTo(0, 0);
    }
    function visit(to, item) {
        reset();
        if (to !== route || item !== key)
            setNav(({ stack, index }) => ({
                stack: [...stack.slice(0, index + 1), [to, item]],
                index: index + 1,
            }));
    }
    function openSearch() {
        if (page !== 'search') flushSync(() => visit('search'));
        search.current?.focus();
    }
    function jump(delta) {
        reset();
        setNav((old) => ({ ...old, index: old.index + delta }));
    }
    function menu(track) {
        setTarget(track);
        open('song');
    }
    function create(list = []) {
        setTarget(list);
        setDrawer(false);
        open('create');
    }

    useEffect(() => {
        const keydown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !panel) {
                e.preventDefault();
                search.current?.focus();
            }
            if (e.key === 'Escape' && !panel) {
                setDrawer(false);
                setQuery('');
            }
        };
        window.addEventListener('keydown', keydown);
        return () => window.removeEventListener('keydown', keydown);
    }, [panel]);

    return {
        panel,
        open,
        close: () => open(null),
        target,
        menu,
        create,
        query,
        setQuery,
        drawer,
        setDrawer,
        search,
        openSearch,
        main,
        page,
        key,
        visit,
        jump,
        reset,
        canGoBack: nav.index > 0,
        canGoForward: nav.index < nav.stack.length - 1,
    };
}
