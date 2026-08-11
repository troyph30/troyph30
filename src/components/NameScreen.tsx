import { useState } from 'react';
import { sound } from '../audio/sound';
import { MAX_NAME_LENGTH } from '../game/constants';
import { DeviceShell } from './DeviceShell';
import { Icon } from './Icon';

interface NameScreenProps {
  image: string;
  onBack: () => void;
  onConfirm: (name: string) => void;
}

const SUGGESTIONS = ['MOCHI', 'BULLY', 'ANSEM', 'ROCKET', 'BULLRUN', 'TOSHI'];

/** Registering the Bull on the device. */
export function NameScreen({ image, onBack, onConfirm }: NameScreenProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const trimmed = name.trim();

  const submit = () => {
    if (!trimmed) {
      setError('A NAME IS REQUIRED — 1 TO 16 CHARACTERS.');
      sound.play('error');
      return;
    }
    sound.play('success');
    onConfirm(trimmed.slice(0, MAX_NAME_LENGTH));
  };

  return (
    <DeviceShell
      legend="REGISTER"
      screen={
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {image ? (
            <div className="preview__frame" style={{ width: 'min(96px, 26vw)' }}>
              <img className="preview__img" src={image} alt="Your Bulltoshi" />
            </div>
          ) : (
            <span className="slot" aria-hidden="true">
              <Icon name="cart-slot" size={18} />
            </span>
          )}

          <div className="field">
            <label className="field__label" htmlFor="pet-name">
              Name your Bull
            </label>
            <input
              id="pet-name"
              className="input"
              placeholder="ENTER NAME"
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
              <span>1–{MAX_NAME_LENGTH} CHARS</span>
              <span>
                {trimmed.length}/{MAX_NAME_LENGTH}
              </span>
            </div>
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
            <p className="lcd-error" role="alert">
              {error}
            </p>
          )}
          {/* Enter submits from the input; the deck key below is the visible action. */}
          <button type="submit" className="sr-only">
            Confirm name
          </button>
        </form>
      }
      controls={
        <div className="keys">
          <button
            type="button"
            className="key key--wide"
            disabled={!trimmed}
            onClick={submit}
          >
            <Icon name="tag" size={14} />
            <span className="key__label">Let&apos;s Go</span>
          </button>
        </div>
      }
      footer={
        <button
          type="button"
          className="pill"
          onClick={() => {
            sound.play('back');
            onBack();
          }}
        >
          Back
        </button>
      }
    />
  );
}
