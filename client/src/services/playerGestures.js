// Le toucher reste un clic jusqu'à ce qu'il ait une direction claire.
const SLOP = 9;
const CHANGE_TRACK = 48;
const CLOSE_PLAYER = 74;

const translate = (x) => 'translate3d(' + x + 'px, 0, 0)';

// Lire la position affichée avant d'interrompre un glissement en cours.
function takeOver(strip) {
    const animations = strip.getAnimations?.() ?? [];
    if (!animations.length) return 0;
    const transform = getComputedStyle(strip).transform;
    const offset = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41;
    const shift = parseFloat(strip.style.left) || 0;
    strip.style.removeProperty('left');
    for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
    }
    return offset + shift;
}

const frames = (from, to) => [{ transform: translate(from) }, { transform: translate(to) }];

function settle(strip, offset, speed = 0, target = 0) {
    strip.style.removeProperty('transform');
    if (Math.abs(offset - target) < 1) return;
    const duration = Math.max(
        160,
        Math.min(400, Math.abs(offset - target) / (0.76 + Math.min(1.5, speed) * 0.45) + 92)
    );
    return strip.animate?.(frames(offset, target), {
        duration,
        fill: target ? 'forwards' : 'none',
        easing: 'cubic-bezier(.22,.65,.25,1)',
    });
}

export function slideTrack(strip, direction) {
    if (!strip || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    settle(strip, takeOver(strip) + direction * strip.clientWidth);
}

export function bindPlayerGestures(surface, expanded, perform) {
    const dialog = expanded && surface.closest('dialog');
    const art = surface.querySelector('.slide-strip');
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    let gesture;
    let pending;

    function changeTrack(action, offset, shift, speed) {
        // Faire avancer les pochettes déjà chargées avant le rendu React et le travail audio.
        if (Math.abs(offset + shift) < 1) {
            art.style.removeProperty('transform');
            perform(action);
            return;
        }
        const animation = settle(art, offset, speed, -shift);
        if (!animation?.cancel || !globalThis.requestAnimationFrame) {
            animation?.cancel();
            perform(action);
            settle(art, offset + shift, speed);
            return;
        }

        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(commit);
        });
        function commit() {
            cancelAnimationFrame(frame);
            pending = null;
            perform(action);
            // Compenser le recentrage dans la mise en page, sans modifier
            // la trajectoire déjà envoyée au compositeur du navigateur.
            art.style.left = shift + 'px';
            animation.onfinish = () => {
                art.style.removeProperty('left');
                animation.cancel();
            };
        }
        pending = {
            commit,
            cancel() {
                cancelAnimationFrame(frame);
                animation.cancel();
            },
        };
    }

    function reset() {
        if (!gesture) return;
        if (gesture.offset || gesture.axis === 'x') settle(art, gesture.offset);
        gesture = null;
        for (const node of [art, dialog]) {
            if (!node) continue;
            node.classList.remove('dragging');
            node.style.removeProperty('translate');
        }
    }

    function start(event) {
        pending?.commit();
        reset();
        if (event.touches.length !== 1 || event.target.closest('input, .timeline, .volume, .icon, a')) return;
        const finger = event.touches[0];
        const origin = takeOver(art);
        if (origin) art.style.transform = translate(origin);
        gesture = {
            origin,
            offset: origin,
            lastTime: event.timeStamp,
            lastX: finger.clientX,
            speed: 0,
            width: art.clientWidth || surface.clientWidth || 320,
            id: finger.identifier,
            x: finger.clientX,
            y: finger.clientY,
            canClose: expanded && dialog.scrollTop <= 0 && !!event.target.closest('.cover'),
        };
    }

    function move(event) {
        if (!gesture) return;
        const finger = event.touches[0];
        if (event.touches.length !== 1 || finger.identifier !== gesture.id || !event.cancelable)
            return reset();
        const dx = finger.clientX - gesture.x;
        const dy = finger.clientY - gesture.y;
        if (!gesture.axis) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
            if (Math.abs(dx) > Math.abs(dy) * 1.2) gesture.axis = 'x';
            else if (gesture.canClose && Math.abs(dy) > Math.abs(dx) * 1.2) gesture.axis = 'y';
            else return reset();
        }
        event.preventDefault();
        if (reduced?.matches) return;
        const horizontal = gesture.axis === 'x';
        const node = horizontal ? art : dialog;
        node.classList.add('dragging');
        if (!horizontal) {
            node.style.translate = '0 ' + dy * 0.8 + 'px';
            return;
        }
        const dt = event.timeStamp - gesture.lastTime;
        if (dt > 0) gesture.speed = Math.abs(finger.clientX - gesture.lastX) / dt;
        gesture.lastTime = event.timeStamp;
        gesture.lastX = finger.clientX;
        gesture.offset = Math.max(-gesture.width, Math.min(gesture.width, gesture.origin + dx));
        node.style.transform = translate(gesture.offset);
    }

    function end(event) {
        if (!gesture) return;
        const { id, axis, x, y, width, offset, speed, lastTime } = gesture;
        const finger = event.changedTouches[0];
        if (!axis || event.touches.length || finger?.identifier !== id) return reset();
        // Empêche Safari de transformer le relâchement en clic sur le mini-lecteur.
        if (event.cancelable) event.preventDefault();
        const dx = finger.clientX - x;
        const dy = finger.clientY - y;
        const change = axis === 'x' && Math.abs(dx) >= CHANGE_TRACK && Math.abs(dx) > Math.abs(dy);
        if (!change) {
            reset();
            if (axis === 'y' && Math.abs(dy) >= CLOSE_PLAYER && Math.abs(dy) > Math.abs(dx)) perform('close');
            return;
        }
        // Conserver la dernière position réellement dessinée pendant le changement de piste.
        gesture = null;
        art.classList.remove('dragging');
        const direction = dx < 0 ? 1 : -1;
        const action = direction === 1 ? 'next' : 'previous';
        if (reduced?.matches) perform(action);
        else changeTrack(action, offset, direction * width, event.timeStamp - lastTime < 100 ? speed : 0);
    }

    // Les gestes reconnus prennent la main sur le défilement natif.
    const listeners = { touchstart: start, touchmove: move, touchend: end, touchcancel: reset };
    for (const [type, callback] of Object.entries(listeners)) {
        surface.addEventListener(type, callback, {
            passive: type === 'touchstart' || type === 'touchcancel',
        });
    }
    return () => {
        pending?.cancel();
        reset();
        for (const [type, callback] of Object.entries(listeners)) surface.removeEventListener(type, callback);
    };
}
