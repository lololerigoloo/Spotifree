import test from 'node:test';
import assert from 'node:assert/strict';
import {
    installedAppleApp,
    prepareInstalledAudio,
    guardRemotePlayback,
} from '../src/services/installedAudio.js';

test('La session musicale est réservée à l’application installée sur iOS', () => {
    const device = { userAgent: 'iPhone', standalone: false, audioSession: { type: 'auto' } };
    prepareInstalledAudio(device);
    assert.equal(device.audioSession.type, 'auto');
    assert.equal(installedAppleApp(device, { matches: true }), true);
    device.standalone = true;
    prepareInstalledAudio(device);
    assert.equal(device.audioSession.type, 'playback');
    const android = { userAgent: 'Android', standalone: true, audioSession: { type: 'auto' } };
    prepareInstalledAudio(android);
    assert.equal(android.audioSession.type, 'auto');
});
test('Une API audio indisponible ou en lecture seule ne bloque pas la lecture', () => {
    const device = { userAgent: 'iPhone', standalone: true };
    assert.doesNotThrow(() => prepareInstalledAudio(device));
    device.audioSession = Object.freeze({ type: 'auto' });
    assert.doesNotThrow(() => prepareInstalledAudio(device));
});

function fixture(t) {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
    const audio = Object.assign(new EventTarget(), {
        ownerDocument: new EventTarget(),
        src: 'song',
        paused: false,
        currentTime: 20,
    });
    const calls = [];
    const guard = guardRemotePlayback(
        audio,
        {
            pause() {
                audio.paused = true;
                calls.push('pause');
            },
            play() {
                audio.paused = false;
                calls.push('play');
            },
            nexttrack() {
                calls.push('next');
            },
            previoustrack() {
                calls.push('previous');
            },
            seekto({ seekTime }) {
                audio.currentTime = seekTime;
            },
        },
        Date.now
    );
    t.after(guard.dispose);
    return { audio, calls, ...guard, tick: (ms) => t.mock.timers.tick(ms) };
}

test('Deux reprises rapides sont regroupées et respectent le délai même si la position avance', (t) => {
    const { actions, audio, tick, calls } = fixture(t);
    actions.pause();
    tick(100);
    actions.play();
    audio.currentTime = 20.5;
    tick(200);
    actions.play();
    tick(299);
    assert.deepEqual(calls, ['pause']);
    tick(1);
    assert.deepEqual(calls, ['pause', 'play']);
    assert.equal(audio.currentTime, 20.5);
    actions.pause();
    tick(900);
    actions.play();
    assert.deepEqual(calls, ['pause', 'play', 'pause', 'play']);
});

test('Une nouvelle pause, une navigation ou la fermeture annule la reprise différée', (t) => {
    const { actions, audio, calls, dispose, tick } = fixture(t);
    for (const change of [
        () => actions.pause(),
        () => actions.nexttrack(),
        () => actions.previoustrack(),
        () => actions.seekto({ seekTime: 3 }),
        () => (audio.src = 'autre'),
        () => audio.ownerDocument.dispatchEvent(new Event('visibilitychange')),
        () => audio.dispatchEvent(new Event('emptied')),
        dispose,
    ]) {
        actions.pause();
        tick(10);
        actions.play();
        change();
        tick(1000);
    }
    assert.equal(calls.includes('play'), false);
    assert.equal(audio.currentTime, 3);
});
