function operation(summary, parameters = [], content = 'application/json') {
    return {
        summary,
        parameters,
        responses: { 200: { description: 'Succès', content: { [content]: {} } } },
    };
}

const page = ['limit', 'offset'].map((name) => ({ name, in: 'query', schema: { type: 'integer' } }));
const id = [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }];
const recoveryResponses = {
    204: { description: 'Opération réussie' },
    400: { description: 'Identifiant ou audio invalide' },
    409: { description: 'Titre indisponible pour cette opération' },
    507: { description: 'Stockage local insuffisant' },
};

module.exports = {
    openapi: '3.0.0',
    info: { title: 'Spotifree', version: '1.0.0', description: 'Bibliothèque locale et historique Spotify' },
    paths: {
        '/health': { get: operation('État du serveur') },
        '/tracks': { get: operation('Bibliothèque avec audio_url et cover_url', page) },
        '/history': { get: operation('Écoutes par date décroissante', page) },
        '/tracks/{id}/audio': { get: operation('Lire un MP3, y compris par plage HTTP', id, 'audio/mpeg') },
        '/tracks/{id}/retry': {
            post: {
                summary: 'Relancer la recherche d’un titre manquant',
                parameters: id,
                responses: recoveryResponses,
            },
        },
        '/tracks/{id}/import': {
            post: {
                summary: 'Importer un MP3 local pour un titre manquant',
                parameters: id,
                requestBody: {
                    required: true,
                    content: { 'audio/mpeg': { schema: { type: 'string', format: 'binary' } } },
                },
                responses: { ...recoveryResponses, 413: { description: 'Fichier de plus de 40 Mio' } },
            },
        },
        '/albums/{id}/cover': { get: operation('Pochette JPEG', id, 'image/jpeg') },
        '/crawler/status': { get: operation('État du crawler et des téléchargements') },
        '/crawler/tracks': { get: operation('Toute la bibliothèque') },
        '/crawler/start': { post: operation('Démarrer la synchronisation') },
        '/crawler/stop': { post: operation('Arrêter la synchronisation et les téléchargements') },
        '/crawler/crawl': { post: operation('Synchroniser une seule fois') },
    },
};
