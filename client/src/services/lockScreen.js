import { isAppleMobile, installedAppleApp, guardRemotePlayback } from './installedAudio.js';
// Le lecteur système ne dispose pas forcément du cookie de la bibliothèque.
async function artwork(src, signal) {
    const image = new Image();
    image.crossOrigin = 'use-credentials';
    const cancel = () => image.removeAttribute('src');
    signal.addEventListener('abort', cancel, { once: true });
    try {
        image.src = src;
        await image.decode();
        signal.throwIfAborted();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 512;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, 512, 512);
        return { src: canvas.toDataURL('image/jpeg', 0.9), type: 'image/jpeg', sizes: '512x512' };
    } finally {
        signal.removeEventListener('abort', cancel);
    }
}

export function showTrack(session, track, cover, load = artwork, audio) {
    const controller = new AbortController();
    const info = { title: track.title || 'Spotifree', artist: track.artist || '', album: track.album || '' };
    let latest;
    function publish(images) {
        if (controller.signal.aborted) return;
        latest = images;
        try {
            session.metadata = new MediaMetadata({ ...info, artwork: images });
        } catch {
            // Certains lecteurs ne prennent en charge que les champs texte.
            session.metadata = new MediaMetadata(info);
        }
    }
    const fallback = cover || new URL('/mark.svg', location.origin).href;
    publish([{ src: fallback }]);
    // Safari peut créer le lecteur système après le premier appel à play().
    const refresh = () => publish(latest);
    const onPlaying = () => {
        if (session.metadata?.title !== info.title || !session.metadata?.artwork?.length) refresh();
    };
    audio?.addEventListener('playing', onPlaying);
    audio?.ownerDocument?.addEventListener('visibilitychange', refresh);

    if (!cover || track.cover_url?.startsWith('/')) {
        load(fallback, controller.signal)
            .then((image) => publish([image]))
            .catch(() => {
                // On garde les métadonnées initiales si la pochette ne peut pas être convertie.
            });
    }
    return () => {
        audio?.removeEventListener('playing', onPlaying);
        audio?.ownerDocument?.removeEventListener('visibilitychange', refresh);
        controller.abort();
        session.metadata = null;
    };
}

export function connectControls(session, audio, actions, device = globalThis.navigator) {
    const apple = isAppleMobile(device);
    const guard = installedAppleApp(device) ? guardRemotePlayback(audio, actions) : null;

    const supported = [];
    for (const [action, handler] of Object.entries(guard?.actions ?? actions)) {
        // Dans Safari, les commandes natives fonctionnent déjà.
        if (apple && !guard && (action === 'play' || action === 'pause')) continue;
        try {
            session.setActionHandler(action, handler);
            supported.push(action);
        } catch {
            // La liste des actions disponibles varie selon le téléphone.
        }
    }
    function releaseActions() {
        guard?.dispose();
        for (const action of supported) session.setActionHandler(action, null);
    }
    // Laisser aussi WebKit déterminer la position et l'état depuis l'élément
    // audio, sans renvoyer une ancienne position après un appui rapide.
    if (apple) return releaseActions;
    function update() {
        session.playbackState = audio.paused || audio.ended ? 'paused' : 'playing';
        if (!session.setPositionState) return;
        const { duration, currentTime, playbackRate } = audio;
        if (!Number.isFinite(duration) || duration <= 0 || !playbackRate) {
            session.setPositionState();
            return;
        }
        session.setPositionState({
            duration,
            playbackRate,
            position: Math.max(0, Math.min(currentTime, duration)),
        });
    }
    const events = ['playing', 'pause', 'ended', 'seeked', 'durationchange', 'ratechange', 'emptied'];
    for (const event of events) audio.addEventListener(event, update);
    update();
    return () => {
        for (const event of events) audio.removeEventListener(event, update);
        releaseActions();
        session.playbackState = 'none';
        session.setPositionState?.();
    };
}
