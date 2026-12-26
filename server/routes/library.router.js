const express = require('express');
const { HTTP_STATUS } = require('../utils/http');

const DEFAULT_PAGE = 50;
const MAX_PAGE = 200;
const MAX_ID = 2147483647;

module.exports = function libraryRouter(music, media, downloads) {
    const router = express.Router();
    if (music?.genres)
        router.get('/dj/genres', async (req, res) => {
            res.set('Cache-Control', 'private, no-store').json(await music.genres.snapshot(music));
        });
    const list = (history) => async (req, res) => {
        const limit = Number(req.query.limit ?? DEFAULT_PAGE);
        const offset = Number(req.query.offset ?? 0);
        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > MAX_PAGE ||
            !Number.isSafeInteger(offset) ||
            offset < 0
        )
            return res.status(HTTP_STATUS.BAD_REQUEST).json({ error: 'Pagination invalide' });
        res.json(await music.getAllMusic(limit, offset, history));
    };
    const file = (audio) => async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id < 1 || id > MAX_ID) return res.sendStatus(HTTP_STATUS.BAD_REQUEST);
        const relative = await music.getPath(id, audio);
        const pattern = audio ? /^[a-zA-Z0-9]+\/[a-zA-Z0-9]+\.mp3$/ : /^[a-zA-Z0-9]+\/cover\.jpg$/;
        if (!relative || !pattern.test(relative)) return res.sendStatus(HTTP_STATUS.NOT_FOUND);
        res.sendFile(relative, { root: media.root, dotfiles: 'deny', maxAge: '1h' });
    };
    function checkId(req, res, next) {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id < 1 || id > MAX_ID) return res.sendStatus(HTTP_STATUS.BAD_REQUEST);
        next();
    }

    router.post('/tracks/:id/retry', checkId, async (req, res) => {
        if ((await media.storage.inspect()).paused) return res.sendStatus(HTTP_STATUS.INSUFFICIENT_STORAGE);
        if (!(await music.recover(Number(req.params.id)))) return res.sendStatus(HTTP_STATUS.CONFLICT);
        downloads?.start();
        res.sendStatus(HTTP_STATUS.NO_CONTENT);
    });
    router.post(
        '/tracks/:id/import',
        checkId,
        express.raw({ type: 'audio/mpeg', limit: '40mb', inflate: false }),
        async (req, res) => {
            if (!Buffer.isBuffer(req.body) || !req.body.length)
                return res.sendStatus(HTTP_STATUS.BAD_REQUEST);
            try {
                const ok = await music.recover(Number(req.params.id), req.body);
                res.sendStatus(ok ? HTTP_STATUS.NO_CONTENT : HTTP_STATUS.CONFLICT);
            } catch (error) {
                if (error.status === HTTP_STATUS.INSUFFICIENT_STORAGE)
                    return res.status(error.status).json({ error: error.message });
                if (/^ffprobe|^ffmpeg|Durée audio/.test(error.message))
                    return res
                        .status(HTTP_STATUS.BAD_REQUEST)
                        .json({ error: 'MP3 invalide ou durée incorrecte.' });
                throw error;
            }
        }
    );
    router.get('/tracks', list(false));
    router.get('/history', list(true));
    router.get('/tracks/:id/audio', file(true));
    router.get('/albums/:id/cover', file(false));
    return router;
};
