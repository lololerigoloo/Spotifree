import { useCallback, useEffect, useRef, useState } from 'react';

export function useToast() {
    const [toast, setToast] = useState('');
    const timeout = useRef();
    useEffect(() => () => clearTimeout(timeout.current), []);

    const notify = useCallback((message) => {
        clearTimeout(timeout.current);
        setToast(message);
        timeout.current = setTimeout(() => setToast(''), 3000);
    }, []);
    return { toast, notify };
}
