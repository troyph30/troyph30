import { sound } from '../audio/sound';
import { DeviceShell } from './DeviceShell';
import { Icon } from './Icon';

interface LandingProps {
  onCreate: () => void;
  onHowItWorks: () => void;
}

/**
 * The unit, powered on and empty. Not a landing page — the product is the
 * object, so the first thing you see is the same case you'll be holding for
 * the rest of the game, waiting for a Bull.
 */
export function Landing({ onCreate, onHowItWorks }: LandingProps) {
  return (
    <DeviceShell
      legend="NO BULL"
      status="on"
      screen={
        <div className="card">
          <p className="card__title">Bulltoshi TamaPet</p>
          <span className="slot slot--active" aria-hidden="true">
            <Icon name="cart-slot" size={20} />
          </span>
          <p className="card__hint">
            NO BULL INSERTED
            <br />
            <span className="card__cursor">READY</span>
          </p>
        </div>
      }
      controls={
        <div className="keys">
          <button
            type="button"
            className="key key--wide"
            onClick={() => {
              sound.unlock();
              sound.play('success');
              onCreate();
            }}
          >
            <Icon name="upload" size={14} />
            <span className="key__label">Create Your Pet</span>
          </button>
        </div>
      }
      footer={
        <button
          type="button"
          className="pill"
          onClick={() => {
            sound.unlock();
            sound.play('select');
            onHowItWorks();
          }}
        >
          <Icon name="info" size={9} />
          How It Works
        </button>
      }
    />
  );
}
