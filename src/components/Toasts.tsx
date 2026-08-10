import type { Toast } from '../hooks/useGame';

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast" key={t.id} data-tone={t.tone}>
          <span className="toast__text">{t.text}</span>
          {t.detail && <span className="toast__detail">{t.detail}</span>}
        </div>
      ))}
    </div>
  );
}
