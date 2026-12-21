import { HardDrive } from 'lucide-react';

const number = new Intl.NumberFormat('fr-CA', { maximumFractionDigits: 2 });
const gb = (bytes) => number.format(bytes / 1e9);

export function Storage({ storage, compact = false }) {
    if (!storage) return null;
    if (storage.unavailable) return <span className="storage-error">Stockage indisponible</span>;
    const { usedBytes, limitBytes, diskLow, paused, warning } = storage;
    const usage = gb(usedBytes) + ' / ' + gb(limitBytes) + ' Go';
    const remaining = gb(Math.max(0, limitBytes - usedBytes));
    const percent = Math.floor((1000 * usedBytes) / limitBytes) / 10;
    const reason = diskLow
        ? 'Moins de 2 Gio libres sur le disque.'
        : usedBytes >= limitBytes
          ? 'Limite de stockage atteinte.'
          : 'Le prochain fichier dépasserait la limite.';
    const state = paused ? 'paused' : warning ? 'warning' : 'normal';
    return (
        <span className={'storage' + (compact ? ' compact' : '')} data-state={state}>
            <span className="storage-label">
                {!compact && (
                    <>
                        <HardDrive />
                        <strong>Stockage local</strong>
                    </>
                )}
                <span>{usage}</span>
            </span>
            <span
                className="storage-bar"
                role="meter"
                aria-label="Stockage local"
                aria-valuemin={0}
                aria-valuemax={limitBytes}
                aria-valuenow={Math.min(usedBytes, limitBytes)}
                aria-valuetext={usage}
            >
                <span style={{ width: Math.min(100, (usedBytes / limitBytes) * 100) + '%' }} />
            </span>
            {!compact && (
                <span className="storage-summary">
                    <span>{number.format(percent)} % utilisés</span>
                    <span>{remaining} Go restants</span>
                </span>
            )}
            {!compact && paused && (
                <strong className="storage-msg">Téléchargements en pause. {reason}</strong>
            )}
        </span>
    );
}
