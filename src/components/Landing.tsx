import { sound } from '../audio/sound';
import { BullMark, Logo } from './Logo';

interface LandingProps {
  onCreate: () => void;
  onHowItWorks: () => void;
}

export function Landing({ onCreate, onHowItWorks }: LandingProps) {
  return (
    <div className="landing">
      <div className="landing__hero">
        <Logo />

        {/* Decorative device preview — shows what you're signing up for. */}
        <div className="preview-device" aria-hidden="true">
          <div className="device">
            <div className="device__top">
              <span className="device__brand">TAMAPET</span>
              <span className="device__leds">
                <span className="led led--on" />
                <span className="led led--on" />
                <span className="led" />
              </span>
            </div>
            <div className="screen">
              <div className="screen__inner">
                <div className="hud">
                  <span className="hud__block">
                    <span className="hud__name">YOUR BULL</span>
                    <span className="hud__meta">DAY 01 · LV 1</span>
                  </span>
                  <span className="hud__block hud__block--right">
                    <span className="hud__mood">HAPPY</span>
                    <span className="hud__meta">BABY BULL</span>
                  </span>
                </div>
                <div className="stage">
                  <div className="stage__floor" />
                  <div className="pet" data-stage="1">
                    <span className="pet__aura" />
                    <BullMark className="pet__img" />
                  </div>
                  <div className="speech">gm</div>
                </div>
                <span className="screen__scan" />
                <span className="screen__glare" />
              </div>
            </div>
          </div>
        </div>

        <p className="landing__lead">
          <strong>Turn your Bulltoshi into a virtual pet.</strong>
          <br />
          Upload your Bull. Give it a name. Raise it.
        </p>

        <div className="landing__actions">
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={() => {
              sound.unlock();
              sound.play('success');
              onCreate();
            }}
          >
            🐂 Create Your Pet
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--block"
            onClick={() => {
              sound.unlock();
              sound.play('select');
              onHowItWorks();
            }}
          >
            How It Works
          </button>
        </div>

        <div className="landing__badges">
          <span className="badge badge--green">No wallet needed</span>
          <span className="badge">100% free</span>
          <span className="badge">Stays on your device</span>
          <span className="badge badge--gold">Plays offline</span>
        </div>
      </div>

      <div className="panel">
        <h2 className="panel__title">How it works</h2>
        <div className="steps">
          {[
            ['01', 'Upload your Bull', 'Upload your Bulltoshi image — PNG, JPG or WEBP.'],
            ['02', 'Name your pet', 'Give your Bull a name. You can change it any time.'],
            ['03', 'Raise it', 'Feed it. Play with it. Clean it. Let it sleep.'],
            ['04', 'Keep it alive', 'Come back every day and watch your Bull grow.'],
          ].map(([num, title, body]) => (
            <div className="step" key={num}>
              <span className="step__num">{num}</span>
              <span>
                <h3 className="step__title">{title}</h3>
                <p className="step__body">{body}</p>
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="footer-note">
        Bulltoshi TamaPet is a free fan-made toy. No wallet connection, no minting, no transactions,
        no tokens — just a pet. Your image never leaves your device.
      </p>
    </div>
  );
}
