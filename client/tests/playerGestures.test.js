import test from 'node:test';
import assert from 'node:assert/strict';
import { bindPlayerGestures } from '../src/services/playerGestures.js';

function fixture(expanded = false) {
    const node = () => ({
        style: {
            removeProperty(name) {
                delete this[name];
            },
        },
        classList: { add() {}, remove() {} },
    });
    const art = node();
    const dialog = { ...node(), scrollTop: 0 };
    const surface = new EventTarget();
    let target = '.cover';
    surface.closest = (selector) => (selector === 'dialog' ? dialog : selector.split(', ').includes(target));
    surface.querySelector = () => art;
    const actions = [];
    const stop = bindPlayerGestures(surface, expanded, (action) => actions.push(action));
    function fire(type, x = 0, y = 0, count = 1) {
        const finger = { identifier: 7, clientX: x, clientY: y };
        const event = Object.assign(new Event('touch' + type, { cancelable: true }), {
            touches: type === 'end' ? [] : Array(count).fill(finger),
            changedTouches: [finger],
        });
        surface.dispatchEvent(event);
        return event.defaultPrevented;
    }
    function drag(x, y, selector = '.cover') {
        target = selector;
        fire('start');
        fire('move', x, y);
        return fire('end', x, y);
    }
    return { actions, fire, drag, stop, art, dialog };
}

for (const expanded of [false, true]) {
    test((expanded ? 'Pochette' : 'Mini-lecteur') + ' : gauche, droite, un seul changement par geste', () => {
        const { drag, actions, art } = fixture(expanded);
        assert.equal(drag(-83, 5), true);
        assert.equal(drag(90, -3), true);
        assert.deepEqual(actions, ['next', 'previous']);
        assert.equal(art.style.transform, undefined);
    });
}

test('Un toucher simple reste un clic, les gestes courts ne déclenchent pas de titre', () => {
    const { drag, actions } = fixture();
    assert.equal(drag(3, 1), false);
    assert.equal(drag(22, 2), true);
    for (const target of ['input', '.timeline', '.volume', '.icon'])
        assert.equal(drag(-100, 0, target), false);
    drag(2, 140);
    assert.deepEqual(actions, []);
});

test('Un glissement vertical sur la pochette ferme le lecteur dans les deux sens', () => {
    const { drag, actions, dialog } = fixture(true);
    assert.equal(drag(12, -115), true);
    assert.equal(actions.pop(), 'close');
    assert.equal(drag(5, 110, '.song-label'), false);
    dialog.scrollTop = 30;
    assert.equal(drag(4, 115), false);
    dialog.scrollTop = 0;
    drag(3, 38);
    drag(91, 90);
    assert.deepEqual(actions, []);
    assert.equal(drag(10, 100), true);
    assert.deepEqual(actions, ['close']);
});

test('Le multitouch, une interruption ou la fermeture annulent le geste', () => {
    const { fire, art, stop, actions } = fixture(true);
    fire('start');
    fire('move', -82);
    fire('move', -92, 0, 2);
    fire('end', -110);
    fire('start');
    fire('move', -85);
    fire('cancel');
    fire('end', -110);
    fire('start');
    fire('move', -80);
    assert.ok(art.style.transform);
    stop();
    assert.equal(art.style.transform, undefined);
    fire('end', -100);
    assert.deepEqual(actions, []);
});

test('La bande suit le doigt puis termine seulement la distance restante', () => {
    const { fire, art } = fixture(true);
    art.clientWidth = 360;
    let frames;
    art.animate = (values) => {
        frames = values;
    };
    fire('start');
    fire('move', -140, 3);
    assert.equal(art.style.transform, 'translate3d(-140px, 0, 0)');
    fire('end', -160, 3);
    assert.equal(frames[0].transform, 'translate3d(220px, 0, 0)');
    assert.equal(frames[1].transform, 'translate3d(0px, 0, 0)');
});

test('Une deuxième glissade reprend la position visible de la pochette', (t) => {
    const { fire, art, actions } = fixture(true);
    let cancelled = false;
    art.getAnimations = () => [{ cancel: () => (cancelled = true) }];
    t.after(() => {
        delete globalThis.getComputedStyle;
        delete globalThis.DOMMatrixReadOnly;
    });
    globalThis.getComputedStyle = () => ({ transform: 'matrix(1,0,0,1,73,0)' });
    globalThis.DOMMatrixReadOnly = class {
        m41 = 73;
    };
    fire('start');
    assert.equal(cancelled, true);
    fire('move', -50);
    assert.equal(art.style.transform, 'translate3d(23px, 0, 0)');
    fire('end', -60);
    assert.deepEqual(actions, ['next']);
});

test('La glissade démarre avant le changement audio et continue sans redémarrer', (t) => {
    const { art, actions, drag } = fixture(true);
    const queue = new Map();
    let id = 0;
    globalThis.requestAnimationFrame = (callback) => queue.set(++id, callback) && id;
    globalThis.cancelAnimationFrame = (key) => queue.delete(key);
    t.after(() => {
        delete globalThis.requestAnimationFrame;
        delete globalThis.cancelAnimationFrame;
    });
    const animation = { cancel() {} };
    let starts = 0;
    art.animate = (frames) => {
        starts++;
        assert.equal(frames[0].transform, 'translate3d(-90px, 0, 0)');
        assert.equal(frames[1].transform, 'translate3d(-320px, 0, 0)');
        return animation;
    };
    drag(-90, 0);
    assert.equal(starts, 1);
    queue.get(1)();
    assert.deepEqual(actions, []);
    queue.get(2)();
    assert.deepEqual(actions, ['next']);
    assert.equal(starts, 1);
    assert.equal(art.style.left, '320px');
    animation.onfinish();
    assert.equal(art.style.left, undefined);
});
