import { useState } from 'react';
import { installedAudioStatus, remoteResumeStatus } from '../../services/installedAudio';

export function LockScreenStatus({ restartAudio }) {
    const [message, setMessage] = useState('');
    const [mode, setMode] = useState('');
    const [lastCommand, setLastCommand] = useState('');
    function check() {
        setLastCommand(remoteResumeStatus());
        setMode(
            installedAudioStatus() ||
                (window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches
                    ? 'App installée'
                    : 'Onglet du navigateur')
        );
        const session = navigator.mediaSession;
        const metadata = session?.metadata;
        if (!session || typeof MediaMetadata === 'undefined')
            return setMessage('Ce navigateur ne propose pas les informations multimédias.');
        if (!metadata?.title)
            return setMessage('Aucun titre dans la session du navigateur. Lance un morceau.');
        const src = metadata.artwork?.[0]?.src;
        const image = src?.startsWith('data:image/')
            ? 'Pochette intégrée'
            : src
              ? 'Pochette par lien'
              : 'Aucune pochette';
        setMessage([metadata.title, metadata.artist, image].filter(Boolean).join(' · '));
    }
    return (
        <details
            className="lock-status"
            onToggle={(e) => {
                if (e.currentTarget.open) check();
            }}
        >
            <summary>Écran verrouillé</summary>
            <p>{mode}</p>
            {lastCommand && <p>{lastCommand}</p>}
            <strong>{message}</strong>
            <button className="option" onClick={restartAudio}>
                Relancer le son
            </button>

            <p>
                Si le son se coupe depuis l’icône, ouvre {window.location.origin}/safari.html dans Safari.
                Ajoute cette page à l’écran d’accueil en désactivant « Ouvrir comme app web ».
            </p>
        </details>
    );
}
