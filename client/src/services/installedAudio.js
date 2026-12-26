export function isAppleMobile(device = globalThis.navigator) {
    return (
        /iPhone|iPad|iPod/.test(device?.userAgent || '') ||
        (device?.platform === 'MacIntel' && device.maxTouchPoints > 1)
    );
}

export function installedAppleApp(
    device = globalThis.navigator,
    display = globalThis.matchMedia?.('(display-mode: standalone)')
) {
    return isAppleMobile(device) && Boolean(device.standalone || display?.matches);
}

// N'activer la session musicale qu'au lancement d'un morceau, jamais à l'ouverture de l'app.
export function prepareInstalledAudio(device = globalThis.navigator) {
    if (!installedAppleApp(device)) return;
    try {
        const session = device.audioSession;
        if (session && session.type !== 'playback') session.type = 'playback';
    } catch {
        // Certaines versions de WebKit exposent l'API sans autoriser le changement.
    }
}

export function installedAudioStatus() {
    if (!installedAppleApp()) return '';
    try {
        if (navigator.audioSession?.type === 'playback') return 'App installée · Mode musique activé';
    } catch {
        // L'élément audio reste utilisable avec la session par défaut.
    }
    return 'App installée · Mode audio par défaut';
}

// Espacer uniquement les commandes système de l'app installée. La barre de
// progression seule ne permet pas de savoir si le téléphone produit du son.
const MIN_PAUSE_MS = 600;
const MAX_LATENESS_MS = 1500;
let lastResume = '';

export function remoteResumeStatus() {
    return lastResume;
}

export function guardRemotePlayback(audio, actions, now = () => performance.now()) {
    let pausedAt;
    let timer;
    const doc = audio.ownerDocument;

    function cancel() {
        clearTimeout(timer);
        timer = undefined;
        pausedAt = undefined;
    }
    function pause() {
        cancel();
        actions.pause();
        pausedAt = now();
        lastResume = 'Pause reçue depuis les commandes système';
    }
    function play() {
        if (timer !== undefined || !audio.paused) return;
        const source = audio.src;
        const delay = pausedAt === undefined ? 0 : MIN_PAUSE_MS - (now() - pausedAt);
        function start() {
            const gap = pausedAt === undefined ? null : Math.round(now() - pausedAt);
            cancel();
            if (source !== audio.src || !audio.paused || audio.error || audio.ended) return;
            if (delay > 0 && gap > MIN_PAUSE_MS + MAX_LATENESS_MS) {
                lastResume = 'Reprise expirée pendant la suspension de l’app';
                return;
            }
            lastResume =
                gap === null
                    ? 'Lecture reçue depuis les commandes système'
                    : 'Reprise demandée ' + gap + ' ms après la pause';
            actions.play();
        }
        if (delay <= 0) return start();
        lastResume = 'Reprise en attente';
        timer = setTimeout(start, delay);
    }

    // Ne jamais rejouer un ordre différé après une action locale ou un changement de titre.
    const events = ['play', 'emptied', 'ended', 'error', 'seeking'];
    for (const event of events) audio.addEventListener(event, cancel);
    doc.addEventListener('visibilitychange', cancel);
    const guarded = { play, pause };
    for (const name of ['nexttrack', 'previoustrack', 'seekto']) {
        if (actions[name])
            guarded[name] = (...args) => {
                cancel();
                actions[name](...args);
            };
    }
    return {
        actions: { ...actions, ...guarded },
        dispose() {
            cancel();
            for (const event of events) audio.removeEventListener(event, cancel);
            doc.removeEventListener('visibilitychange', cancel);
        },
    };
}
