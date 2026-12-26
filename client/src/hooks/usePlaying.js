import { useSyncExternalStore } from 'react';

export function usePlaying({ playback }, selected = true) {
    return useSyncExternalStore(playback.subscribe, () => selected && playback.snapshot());
}
