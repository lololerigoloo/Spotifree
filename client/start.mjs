import process from 'node:process';
import config from './vite.config.js';

const { host, port } = config.server;
const url = `http://${host}:${port}/`;

// Une autre origine aurait un stockage distinct pour les favoris et les playlists.
async function alreadyRunning() {
    const response = await fetch(url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(2000),
    }).catch(() => null);
    return response?.ok && response.headers.get('X-Spotifree-Client') === 'vite';
}

if (process.argv.length === 2 && (await alreadyRunning())) {
    console.log(`Spotifree est déjà lancé. Ouvre ${url}`);
} else {
    // Conserver le comportement de la CLI Vite, notamment les options et les raccourcis.
    await import(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')));
}
