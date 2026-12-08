import { useState } from 'react';
import type { FormEvent } from 'react';
import { isValidPinFormat, verifyPin } from '../domain/security';

interface PinLockScreenProps {
  storedPinHash: string;
  onUnlock: () => void;
}

export function PinLockScreen({ storedPinHash, onUnlock }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidPinFormat(pin)) {
      setError('Inserisci un PIN numerico valido di 4–6 cifre.');
      return;
    }

    setChecking(true);
    try {
      const ok = await verifyPin(pin, storedPinHash);
      if (ok) {
        setPin('');
        onUnlock();
      } else {
        setError('PIN errato. Controlla le cifre e riprova.');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <main className="pin-lock-wrapper">
      <section className="pin-lock-card" aria-labelledby="pin-lock-title">
        <h1 id="pin-lock-title" className="app-title">
          Archivio protetto da PIN
        </h1>
        <p className="app-subtitle">
          Inserisci il PIN locale configurato su questo dispositivo per accedere
          all’elenco dei dispositivi Wi-Fi.
        </p>

        <form onSubmit={handleSubmit} className="choice-stack" noValidate>
          <div className="field">
            <label htmlFor="pin-unlock-input">PIN locale (4–6 cifre)</label>
            <input
              id="pin-unlock-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              autoFocus
              className="input-control mono"
              value={pin}
              disabled={checking}
              onChange={(e) => {
                setError(null);
                setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
            />
          </div>

          {error ? (
            <div className="field-error" role="alert">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={checking || pin.length < 4}
          >
            {checking ? 'Verifica…' : 'Sblocca archivio'}
          </button>
        </form>
      </section>
    </main>
  );
}
