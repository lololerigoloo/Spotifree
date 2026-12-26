export const remote = globalThis.location?.port === '5080';
export const api = remote
    ? globalThis.location.origin
    : import.meta.env?.VITE_API_URL ||
      (globalThis.location?.hostname === 'localhost' ? 'http://localhost:5020' : 'http://127.0.0.1:5020');
export const media = (path) => path && new URL(path, api).href;

export class LibraryApi {
    constructor(base = api, request = globalThis.fetch.bind(globalThis)) {
        this.base = base;
        this.request = (url, options) => request(url, { ...options, credentials: 'include' });
    }

    async get(path, signal) {
        const response = await this.request(this.base + path, {
            signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
    }

    async load(pages, signal) {
        const size = 100;
        const [tracks, status, ...history] = await Promise.all([
            this.get('/crawler/tracks', signal),
            this.get('/crawler/status', signal),
            ...Array.from({ length: pages }, (_, i) =>
                this.get('/history?limit=' + size + '&offset=' + i * size, signal)
            ),
        ]);
        return { tracks, status, history: history.flat(), more: history.at(-1).length === size };
    }

    async crawler(path, method = 'POST') {
        const response = await this.request(this.base + '/crawler/' + path, {
            method,
            signal: AbortSignal.timeout(30000),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok)
            throw new Error(
                data?.error ||
                    (response.status === 507
                        ? 'Stockage insuffisant.'
                        : 'Action impossible. Actualise la page.')
            );
        return data;
    }

    recover(id, file) {
        const options = { method: 'POST' };
        if (file) {
            options.body = file;
            options.headers = { 'Content-Type': 'audio/mpeg' };
        }
        return this.request(this.base + '/tracks/' + id + (file ? '/import' : '/retry'), options);
    }
}

export const libraryApi = new LibraryApi();
