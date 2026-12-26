const maxBytes = 20 * 1024 * 1024;

export function upcoming(queue, index, repeat) {
    if (repeat === 2) return [];
    const urls = [];
    for (let step = 1; step < queue.length && step <= 2; step++) {
        const pos = index + step;
        if (pos >= queue.length && !repeat) break;
        urls.push(queue[pos % queue.length].audio_url);
    }
    return urls;
}

export function neighbors(queue, index, repeat) {
    if (queue.length < 2) return [];
    const next = queue[(index + 1) % queue.length].audio_url;
    const previous = queue[(index + queue.length - 1) % queue.length].audio_url;
    return [...new Set([next, previous, ...upcoming(queue, index, repeat)])];
}

export class AudioCache {
    files = new Map();
    active = null;
    currentFile = null;
    pending = null;
    constructor(request = globalThis.fetch.bind(globalThis)) {
        this.request = request;
    }
    async prepare(urls) {
        const wanted = new Set(urls);
        this.wanted = wanted;
        for (const url of this.files.keys()) if (!wanted.has(url)) this.files.delete(url);
        if (this.pending) {
            if (this.pending.url === urls.find((url) => !this.files.has(url))) return;
            this.pending.controller.abort();
            this.pending = null;
        }
        await this.fill(wanted);
    }
    async fill(wanted) {
        for (const url of wanted) {
            if (this.files.has(url)) continue;
            const controller = new AbortController();
            this.pending = { url, controller };
            try {
                const response = await this.request(url, {
                    signal: controller.signal,
                    priority: 'low',
                    credentials: 'include',
                });
                const length = Number(response.headers.get('content-length'));
                if (
                    response.status !== 200 ||
                    !(length > 0 && length <= maxBytes) ||
                    !response.headers.get('content-type')?.startsWith('audio/')
                ) {
                    controller.abort();
                } else {
                    const blob = await response.blob();
                    if (!controller.signal.aborted && blob.size === length) this.files.set(url, blob);
                }
            } catch {
                // Le lecteur peut toujours demander le fichier directement.
            }
            if (this.pending?.controller !== controller) return;
            this.pending = null;
            if (this.wanted !== wanted) return this.fill(this.wanted);
        }
    }
    source(url) {
        if (this.active) URL.revokeObjectURL(this.active);
        const file = this.files.get(url);
        if (this.currentFile) this.files.set(this.currentFile.url, this.currentFile.blob);
        this.currentFile = file ? { url, blob: file } : null;
        this.files.delete(url);
        this.active = file ? URL.createObjectURL(file) : null;
        return this.active || url;
    }
    dispose() {
        this.pending?.controller.abort();
        this.pending = null;
        this.files.clear();
        this.currentFile = null;
        if (this.active) URL.revokeObjectURL(this.active);
        this.active = null;
    }
}
