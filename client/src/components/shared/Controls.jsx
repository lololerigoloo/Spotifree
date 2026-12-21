import { useEffect, useRef, useState } from 'react';
import { Disc3, Heart, X } from 'lucide-react';
import { media } from '../../services/libraryApi';

export function IconButton({ label, children, active, className = '', ...props }) {
    return (
        <button
            className={'icon ' + className + (active ? ' active' : '')}
            title={label}
            aria-label={label}
            aria-pressed={active}
            {...props}
        >
            {children}
        </button>
    );
}

export function Cover({ track, className = '', eager = false }) {
    const [broken, setBroken] = useState('');
    const src = media(track?.cover_url);
    return (
        <span className={'cover ' + className}>
            {src && broken !== src ? (
                <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} onError={() => setBroken(src)} />
            ) : (
                <Disc3 />
            )}
        </span>
    );
}

export function Like({ track, liked, toggleLike }) {
    const active = liked.includes(track.id);
    return (
        <IconButton
            label={active ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            active={active}
            onClick={() => toggleLike(track)}
        >
            <Heart fill={active ? 'currentColor' : 'none'} />
        </IconButton>
    );
}

export function Dialog({ title, close, children, className = '' }) {
    const ref = useRef(null);
    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return (
        <dialog
            ref={ref}
            className={className}
            aria-label={title}
            onCancel={close}
            onClick={(e) => {
                if (e.target === ref.current) close();
            }}
        >
            <div className="dialog-inner">
                <header>
                    <h2>{title}</h2>
                    <IconButton label="Fermer" onClick={close}>
                        <X />
                    </IconButton>
                </header>
                {children}
            </div>
        </dialog>
    );
}
