export function restoreQueue(saved, tracks, now = Date.now()) {
    const { state, saved_at } = saved;
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const resolve = (ids) => ids.map((id) => byId.get(id)).filter(Boolean);
    const current = byId.get(state.queue[state.index]);
    if (!current) return null;
    const queue = resolve(state.queue);
    const index = resolve(state.queue.slice(0, state.index)).length;
    const elapsed = (now - Date.parse(saved_at)) / 1000;
    // Une session interrompue ou un appareil hors ligne ne continue pas à avancer indéfiniment.
    const advance = state.playing && elapsed > 0 && elapsed < 10 ? elapsed : 0;
    const position = Math.min(
        state.position + advance,
        current.duration ? Math.max(0, current.duration / 1000 - 0.25) : Infinity
    );
    return { ...state, queue, index, position, original: resolve(state.original) };
}
