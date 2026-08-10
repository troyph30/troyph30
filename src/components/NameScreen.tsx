import { useState } from 'react';
import { sound } from '../audio/sound';
import { MAX_NAME_LENGTH } from '../game/constants';
import { Logo } from './Logo';

interface NameScreenProps {
  image: string;
  onBack: () => void;
  onConfirm: (name: string) => void;
}

const SUGGESTIONS = ['MOCHI', 'BULLY', 'ANSEM', 'ROCKET', 'BULLRUN', 'TOSHI'];

export function NameScreen({ image, onBack, onConfirm }: NameScreenProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const trimmed = name.trim();

  const submit = () => {
    if (!trimmed) {
      setError('Your bull needs a name — 1 to 16 characters.');
      sound.play('error');
      return;
    }
    sound.play('success');
    onConfirm(trimmed.slice(0, MAX_NAME_LENGTH));
  };

  return (
    <div className="landing">
      <Logo small showSub={false} />

      <div className="panel">
        <h2 className="panel__title">Name your Bull</h2>

        <div className="preview" style={{ marginBottom: 16 }}>
          <div className="preview__frame" style={{ width: 'min(180px, 46vw)' }}>
            {image ? (
              <img className="preview__img" src={image} alt="Your Bulltoshi" />
            ) : (
              <span className="pet__placeholder" style={{ border: 'none' }}>
                NO IMAGE
              </span>
            )}
          </div>
        </div>

        <form
          className="field"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="field__label" htmlFor="pet-name">
            Pet name
          </label>
          <input
            id="pet-name"
            className="input"
            placeholder="Name your Bull..."
            value={name}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            autoCapitalize="characters"
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
          <div className="field__meta">
            <span>1–{MAX_NAME_LENGTH} characters</span>
            <span>
              {trimmed.length}/{MAX_NAME_LENGTH}
            </span>
          </div>

          <div className="name-suggestions">
            {SUGGESTIONS.map((s) => (
              <button
                type="button"
                className="chip"
                key={s}
                onClick={() => {
                  sound.play('click');
                  setName(s);
                  setError(null);
                }}
              >
                {s}
              </button>
            ))}
          </div>

          {error && (
            <p className="error-msg" role="alert">
              <span aria-hidden="true">⚠️</span> {error}
            </p>
          )}

          <button type="submit" className="btn btn--primary btn--block" disabled={!trimmed}>
            Let&apos;s Go →
          </button>
        </form>
      </div>

      <button
        type="button"
        className="btn btn--ghost btn--block"
        onClick={() => {
          sound.play('back');
          onBack();
        }}
      >
        ← Back
      </button>
    </div>
  );
}
