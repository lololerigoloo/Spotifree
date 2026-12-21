import { useEffect, useState } from 'react';

export function useSaved(key, initial) {
    const name = 'spotifree.' + key;
    const [value, setValue] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem(name)) ?? initial;
        } catch {
            return initial;
        }
    });
    useEffect(() => {
        try {
            localStorage.setItem(name, JSON.stringify(value));
        } catch {
            /* La session reste utilisable si le stockage du navigateur est bloqué. */
        }
    }, [name, value]);
    return [value, setValue];
}
