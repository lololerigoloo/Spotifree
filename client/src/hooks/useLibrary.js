import { useCallback, useEffect, useState } from 'react';
import { libraryApi } from '../services/libraryApi';

export function useLibrary() {
    const [data, setData] = useState({ tracks: [], history: [], loading: true });
    const [version, setVersion] = useState(0);
    const [pages, setPages] = useState(1);
    const refresh = useCallback(() => setVersion((n) => n + 1), []);
    useEffect(() => {
        const controller = new AbortController();
        let timer;
        async function update() {
            try {
                const result = await libraryApi.load(pages, controller.signal);
                if (controller.signal.aborted) return;
                setData(result);
            } catch {
                if (controller.signal.aborted) return;
                setData((old) => ({ ...old, loading: false, error: true }));
            }
            timer = setTimeout(update, 30000);
        }
        update();
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [version, pages]);
    return { ...data, refresh, loadMore: () => setPages((n) => n + 1) };
}
