export function applyChange(p, change) {
    const { type, id, name, ids, track, date } = change;
    if (type === 'import') {
        if (p.imports.includes(id)) return p;
        const playlists = [...p.playlists];
        for (const item of change.playlists) {
            const index = playlists.findIndex((v) => v.id === item.id);
            if (index < 0) playlists.push(item);
            else {
                const old = playlists[index];
                playlists[index] = { ...old, ids: [...new Set([...old.ids, ...item.ids])] };
            }
        }
        const events = new Map([...p.recent, ...change.recent].map((h) => [h.id + '@' + h.date, h]));
        return {
            ...p,
            name: p.name || name,
            playlists,
            imports: [...p.imports, id],
            recent: [...events.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
            skipped: [...p.skipped, ...change.skipped],
        };
    }
    if (type === 'name') return { ...p, name };
    if (type === 'listen') {
        if (p.recent.some((h) => h.id === id && h.date === date)) return p;
        return {
            ...p,
            recent: [{ id, date }, ...p.recent].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
        };
    }
    if (type === 'skip')
        return p.skipEvents?.includes(change.event)
            ? p
            : {
                  ...p,
                  skipped: [id, ...p.skipped],
                  skipEvents: [change.event, ...(p.skipEvents || [])].slice(0, 500),
              };
    if (type === 'create')
        return p.playlists.some((v) => v.id === id)
            ? p
            : { ...p, playlists: [{ id, name, ids }, ...p.playlists] };
    if (type === 'delete') return { ...p, playlists: p.playlists.filter((v) => v.id !== id) };
    return {
        ...p,
        playlists: p.playlists.map((v) => {
            if (v.id !== id) return v;
            if (type === 'rename') return { ...v, name };
            if (type === 'add') return { ...v, ids: [...new Set([...v.ids, track])] };
            if (type === 'remove') return { ...v, ids: v.ids.filter((n) => n !== track) };
            return v;
        }),
    };
}
