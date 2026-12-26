import { useState, useEffect } from 'react';
import { api } from '../services/libraryApi';
import App from '../App';

export default function AccountGate() {
    const [account, setAccount] = useState(undefined);
    const [error, setError] = useState('');
    const [wait, setWait] = useState(0);
    const [register, setRegister] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        fetch(api + '/account', { credentials: 'include' })
            .then(async (r) => {
                if (r.status === 401) return null;
                if (!r.ok) throw Error();
                return r.json();
            })
            .then(setAccount)
            .catch(() => {
                setAccount(null);
                setError('Serveur indisponible. Réessaie dans un instant.');
            });
    }, []);
    useEffect(() => {
        if (!wait) return;
        const timer = setTimeout(() => setWait(wait - 1), 1000);
        return () => clearTimeout(timer);
    }, [wait]);
    async function login(event) {
        event.preventDefault();
        if (wait || busy) return;
        const data = new FormData(event.currentTarget);
        if (register && data.get('password') !== data.get('confirm'))
            return setError('Les mots de passe ne correspondent pas.');
        data.delete('confirm');
        setBusy(true);
        setError('');
        try {
            const response = await fetch(api + (register ? '/account/register' : '/account/login'), {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.fromEntries(data)),
            });
            if (response.status === 429) return setWait(Number(response.headers.get('Retry-After')) || 60);
            if (response.status === 409)
                return setError('Cette adresse est déjà utilisée. Essaie de te connecter.');
            if (response.status === 400)
                return setError('Vérifie ton courriel et ton mot de passe (12 à 256 caractères).');
            if (response.status === 401) return setError('Identifiant ou mot de passe incorrect.');
            if (!response.ok) throw Error();
            setAccount(await response.json());
        } catch {
            setError('Connexion impossible. Vérifie le serveur et sa configuration.');
        } finally {
            setBusy(false);
        }
    }
    async function logout() {
        try {
            const r = await fetch(api + '/account/logout', { method: 'POST', credentials: 'include' });
            if (!r.ok && r.status !== 401) throw Error();
            setAccount(null);
        } catch {
            window.alert('Déconnexion impossible. Vérifie le réseau et réessaie.');
        }
    }
    if (account && !account.profile)
        return (
            <p>
                Redémarre le serveur Spotifree pour activer les profils synchronisés, puis recharge cette
                page.
            </p>
        );
    if (account) return <App account={account} logout={logout} />;
    return (
        <div className="sign-in">
            {account === undefined ? (
                <p>Connexion à Spotifree…</p>
            ) : (
                <form key={String(register)} onSubmit={login}>
                    <div className="wordmark">
                        <img src="/mark.svg" alt="" width="34" />
                        Spotifree
                    </div>
                    <h1>{register ? 'Créer un compte' : 'Se connecter'}</h1>
                    <p>Retrouve tes titres aimés sur tous tes appareils.</p>
                    <label>
                        {register ? 'Adresse courriel' : 'Courriel ou ancien identifiant'}
                        <input
                            name={register ? 'email' : 'username'}
                            type={register ? 'email' : 'text'}
                            maxLength={254}
                            required
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck={false}
                        />
                    </label>
                    <label>
                        Mot de passe
                        <input
                            type="password"
                            name="password"
                            required
                            minLength={register ? 12 : undefined}
                            maxLength={register ? 256 : undefined}
                            placeholder={register ? '12 caractères minimum' : undefined}
                            autoComplete={register ? 'new-password' : 'current-password'}
                        />
                    </label>
                    {register && (
                        <label>
                            Confirmer le mot de passe
                            <input type="password" name="confirm" autoComplete="new-password" required />
                        </label>
                    )}
                    {location.protocol === 'http:' &&
                        !['localhost', '127.0.0.1'].includes(location.hostname) && (
                            <small>
                                Connexion HTTP non chiffrée. Utilise uniquement un réseau privé de confiance
                                et un mot de passe unique.
                            </small>
                        )}
                    <div role="alert">{error}</div>
                    <button disabled={busy || wait > 0}>
                        {wait
                            ? 'Réessaie dans ' + wait + ' s'
                            : busy
                              ? 'Veuillez patienter…'
                              : register
                                ? 'Créer mon compte'
                                : 'Se connecter'}
                    </button>
                    <button
                        className="account-switch"
                        type="button"
                        disabled={busy}
                        onClick={() => {
                            setRegister(!register);
                            setError('');
                        }}
                    >
                        {register ? 'Déjà un compte ? Se connecter' : 'Créer un compte'}
                    </button>
                </form>
            )}
        </div>
    );
}
