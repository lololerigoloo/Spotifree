import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayback } from '../src/services/playback.js';

test('Lecture, pause, lecture sans attendre les événements audio', async () => {
    const playback = createPlayback();
    const changes = [];
    const unsubscribe = playback.subscribe(() => changes.push(playback.snapshot()));
    const failures = [];
    const audio = {
        paused: true,
        play() {
            this.paused = false;
            return new Promise((_, reject) => failures.push(reject));
        },
        pause() {
            this.paused = true;
        },
    };
    let errors = 0;
    const failed = () => errors++;
    playback.resume(audio, failed);
    playback.pause(audio);
    playback.resume(audio, failed);
    failures[0](new Error('ancienne lecture'));
    await Promise.resolve();
    playback.sync(audio);
    assert.deepEqual(changes, [true, false, true]);
    assert.equal(errors, 0);
    audio.paused = true;
    failures[1](new Error('lecture refusée'));
    await Promise.resolve();
    assert.equal(errors, 1);
    assert.equal(playback.snapshot(), false);
    unsubscribe();
});

function fixture() {
    const player = createPlayback();
    const pending = [];
    const audio = {
        src: 'mix.mp3',
        currentTime: 42,
        readyState: 4,
        paused: false,
        play() {
            this.paused = false;
            return new Promise((resolve, reject) => pending.push({ resolve, reject }));
        },
        pause() {
            this.paused = true;
        },
    };
    player.pause(audio);
    player.resume(audio, () => assert.fail('Échec inattendu'));
    return { player, audio, pending };
}

test('Une reprise interrompue est retentée une seule fois à la même position', async () => {
    const { audio, pending } = fixture();
    audio.paused = true;
    pending[0].reject(new DOMException('Pause tardive', 'AbortError'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(pending.length, 2);
    assert.equal(audio.currentTime, 42);
    assert.equal(audio.paused, false);
    pending[1].resolve();
});

test('Une reprise figée est relancée, sans toucher à une pause, au chargement ou à une lecture qui avance', async () => {
    const frozen = fixture(),
        paused = fixture(),
        normal = fixture(),
        buffering = fixture(),
        disposed = fixture();
    paused.player.pause(paused.audio);
    normal.audio.currentTime += 0.2;
    buffering.audio.readyState = 2;
    disposed.player.cancel();
    await new Promise((resolve) => setTimeout(resolve, 850));
    assert.equal(frozen.pending.length, 2);
    frozen.pending[0].reject(new DOMException('Ancien essai', 'AbortError'));
    await Promise.resolve();
    assert.equal(frozen.audio.paused, false);
    assert.equal(paused.audio.paused, true);
    for (const state of [paused, normal, buffering, disposed]) assert.equal(state.pending.length, 1);
});
