import { setImmediate } from 'node:timers';
import test from 'node:test';
import assert from 'node:assert/strict';
import { isAppleMobile } from '../src/services/installedAudio.js';
import { showTrack, connectControls } from '../src/services/lockScreen.js';

test('Le dernier titre garde sa pochette même si la précédente arrive en retard', async (t) => {
    globalThis.MediaMetadata = class {
        constructor(info) {
            Object.assign(this, info);
        }
    };
    t.after(() => delete globalThis.MediaMetadata);
    const session = {};
    let finish;
    const track = { title: 'Premier', artist: 'Artiste', album: 'Album', cover_url: '/albums/1/cover' };
    const clear = showTrack(
        session,
        track,
        'http://local/1',
        () =>
            new Promise((resolve) => {
                finish = resolve;
            })
    );
    clear();
    const end = showTrack(session, { ...track, title: 'Deuxième' }, 'http://local/2', async () => ({
        src: 'data:image/jpeg;base64,Ag==',
    }));
    finish({ src: 'ancienne' });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(session.metadata.title, 'Deuxième');
    assert.equal(session.metadata.artist, 'Artiste');
    assert.equal(session.metadata.album, 'Album');
    assert.equal(session.metadata.artwork[0].src, 'data:image/jpeg;base64,Ag==');
    end();
    assert.equal(session.metadata, null);
});
test('Les commandes compatibles restent disponibles et suivent la lecture', () => {
    const audio = Object.assign(new EventTarget(), {
        paused: false,
        currentTime: 23,
        duration: 180,
        playbackRate: 1,
    });
    const handlers = {};
    const session = {
        setActionHandler(action, fn) {
            if (action === 'seekto') throw Error();
            handlers[action] = fn;
        },
        setPositionState(p) {
            this.position = p;
        },
    };
    let index = 0;
    const clear = connectControls(session, audio, {
        seekto: () => {},
        nexttrack: () => index++,
        previoustrack: () => index--,
        pause: () => {
            audio.paused = true;
            audio.dispatchEvent(new Event('pause'));
        },
    });
    assert.equal(session.playbackState, 'playing');
    assert.equal(session.position.position, 23);
    handlers.nexttrack();
    assert.equal(index, 1);
    handlers.previoustrack();
    assert.equal(index, 0);
    handlers.pause();
    assert.equal(session.playbackState, 'paused');
    clear();
    assert.equal(handlers.nexttrack, null);
    assert.equal(session.playbackState, 'none');
});

test('La session rétablit le titre et la pochette au démarrage et au verrouillage', async (t) => {
    globalThis.MediaMetadata = class {
        constructor(info) {
            Object.assign(this, info);
        }
    };
    t.after(() => delete globalThis.MediaMetadata);
    const audio = Object.assign(new EventTarget(), { ownerDocument: new EventTarget() });
    const session = {};
    const stop = showTrack(
        session,
        { title: 'Le titre', cover_url: '/cover' },
        'http://local/cover',
        async () => ({ src: 'data:image/jpeg;base64,Ag==' }),
        audio
    );
    await new Promise((resolve) => setImmediate(resolve));
    session.metadata = null;
    audio.dispatchEvent(new Event('playing'));
    assert.equal(session.metadata.title, 'Le titre');
    session.metadata = null;
    audio.ownerDocument.dispatchEvent(new Event('visibilitychange'));
    assert.equal(session.metadata.artwork[0].src, 'data:image/jpeg;base64,Ag==');
    stop();
    audio.dispatchEvent(new Event('playing'));
    assert.equal(session.metadata, null);
});

test('Dans Safari sur iPhone, lecture et pause restent natives sans écraser la position système', () => {
    const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', standalone: false };
    assert.equal(isAppleMobile(iphone), true);
    assert.equal(isAppleMobile({ platform: 'MacIntel', maxTouchPoints: 5 }), true);
    assert.equal(isAppleMobile({ userAgent: 'Android' }), false);
    const handlers = new Map();
    const session = {
        setActionHandler(name, fn) {
            if (fn) handlers.set(name, fn);
            else handlers.delete(name);
        },
        setPositionState() {
            assert.fail('position gérée par iOS');
        },
        set playbackState(value) {
            assert.fail('état géré par iOS ' + value);
        },
    };
    let index = 0;
    const audio = new EventTarget();
    const clear = connectControls(
        session,
        audio,
        {
            play: () => {},
            pause: () => {},
            nexttrack: () => index++,
            previoustrack: () => index--,
            seekto: () => {},
        },
        iphone
    );
    assert.deepEqual([...handlers.keys()], ['nexttrack', 'previoustrack', 'seekto']);
    audio.dispatchEvent(new Event('pause'));
    audio.dispatchEvent(new Event('playing'));
    handlers.get('nexttrack')();
    assert.equal(index, 1);
    handlers.get('previoustrack')();
    assert.equal(index, 0);
    clear();
    assert.equal(handlers.size, 0);
});

test('L’icône iPhone intercepte lecture et pause, sans imposer de position à iOS', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const audio = Object.assign(new EventTarget(), {
        ownerDocument: new EventTarget(),
        paused: false,
        src: 'track',
    });
    const handlers = new Map();
    const session = {
        setActionHandler(name, fn) {
            if (fn) handlers.set(name, fn);
            else handlers.delete(name);
        },
    };
    const calls = [];
    const stop = connectControls(
        session,
        audio,
        {
            play() {
                calls.push('play');
                audio.paused = false;
            },
            pause() {
                calls.push('pause');
                audio.paused = true;
            },
            nexttrack() {
                calls.push('next');
            },
        },
        { userAgent: 'iPhone', standalone: true }
    );
    handlers.get('pause')();
    handlers.get('play')();
    assert.deepEqual(calls, ['pause']);
    t.mock.timers.tick(700);
    assert.deepEqual(calls, ['pause', 'play']);
    handlers.get('pause')();
    handlers.get('play')();
    stop();
    t.mock.timers.tick(1000);
    assert.deepEqual(calls, ['pause', 'play', 'pause']);
    assert.equal(handlers.size, 0);
});
