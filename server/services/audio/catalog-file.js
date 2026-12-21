const { createWriteStream } = require('node:fs');
const { pipeline } = require('node:stream/promises');

const OK = 200;
const MAX_BYTES = 104857600;

module.exports = async function saveAudio(response, target, signal) {
    if (
        response.status !== OK ||
        !response.body ||
        Number(response.headers.get('content-length')) > MAX_BYTES ||
        !/^(audio\/|application\/octet-stream)/i.test(response.headers.get('content-type') || '')
    ) {
        await response.body?.cancel();
        throw new Error('Fichier audio non valide ou trop volumineux.');
    }
    await pipeline(
        response.body,
        async function* (chunks) {
            let size = 0;
            for await (const chunk of chunks) {
                size += chunk.length;
                if (size > MAX_BYTES) throw new Error('Fichier audio trop volumineux.');
                yield chunk;
            }
        },
        createWriteStream(target, { flags: 'wx' }),
        { signal }
    );
};
