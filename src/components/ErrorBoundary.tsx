import { Component, type ErrorInfo, type ReactNode } from 'react';
import { SAVE_KEY } from '../game/constants';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Last line of defence: an unexpected render error shows a friendly screen
 * (with the save still intact) instead of a blank page.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('TamaPet crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="app">
        <div className="stack">
          <div className="panel">
            <h2 className="panel__title">Something went wrong</h2>
            <p className="note">
              The game hit an unexpected error. Your pet is still saved in this browser — reloading
              usually fixes it.
            </p>
            <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
              <button
                type="button"
                className="btn btn--primary btn--block"
                onClick={() => window.location.reload()}
              >
                Reload Game
              </button>
              <button
                type="button"
                className="btn btn--danger btn--block"
                onClick={() => {
                  try {
                    window.localStorage.removeItem(SAVE_KEY);
                  } catch {
                    /* nothing to do */
                  }
                  window.location.reload();
                }}
              >
                Clear Save &amp; Start Over
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
