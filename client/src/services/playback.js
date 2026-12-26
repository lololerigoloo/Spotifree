// Une reprise peut être interrompue par la fin asynchrone de la pause précédente.
const QUICK_RESUME_MS = 1000;
const CHECK_PROGRESS_MS = 750;

export function createPlayback() {
    let playing = false;
    let revision = 0;
    let lastPause = -Infinity;
    let timer;
    const listeners = new Set();

    function cancel() {
        clearTimeout(timer);
        revision++;
    }

    function sync(audio) {
        const next = !audio.paused && !audio.ended && !audio.error;
        if (next === playing) return;
        playing = next;
        for (const update of listeners) update();
    }

    function pause(audio) {
        cancel();
        lastPause = performance.now();
        audio.pause();
        sync(audio);
    }

    function resume(audio, failed) {
        cancel();
        let request = revision;
        const source = audio.src;
        const rapid = performance.now() - lastPause < QUICK_RESUME_MS;
        lastPause = -Infinity;
        const current = () => request === revision && audio.src === source;

        function attempt(retry) {
            const attemptId = request;
            const start = audio.currentTime;
            const promise = audio.play();
            sync(audio);
            // L'état paused peut être faux alors que la position reste figée.
            if (rapid && !retry) {
                timer = setTimeout(() => {
                    if (
                        !current() ||
                        audio.paused ||
                        audio.ended ||
                        audio.error ||
                        audio.seeking ||
                        audio.readyState < 3 ||
                        audio.currentTime !== start
                    )
                        return;
                    recover();
                }, CHECK_PROGRESS_MS);
            }
            promise.catch((error) => {
                if (!current() || attemptId !== revision) return;
                clearTimeout(timer);
                if (rapid && !retry && error.name === 'AbortError' && !audio.ended && !audio.error) {
                    timer = setTimeout(recover, 0);
                    return;
                }
                if (!audio.paused) audio.pause();
                sync(audio);
                if (error.name !== 'AbortError' || retry) failed();
            });
        }

        function recover() {
            if (!current() || audio.ended || audio.error) return;
            // Invalider la promesse initiale avant d'interrompre le moteur audio.
            request = ++revision;
            audio.pause();
            attempt(true);
        }
        attempt(false);
    }
    return {
        snapshot: () => playing,
        subscribe(update) {
            listeners.add(update);
            return () => listeners.delete(update);
        },
        sync,
        resume,
        pause,
        cancel,
    };
}
