import { useCallback, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { ImageError, processImageFile, type ProcessedImage } from '../game/image';
import { fitImageForStorage } from '../game/storage';
import { Logo } from './Logo';

interface UploadScreenProps {
  onBack: () => void;
  /** Receives the artwork exactly as it will be stored, plus any storage notice. */
  onReady: (dataUrl: string, notice: string | null) => void;
  /** Lets players start without a picture if their file keeps failing. */
  onSkip: () => void;
}

export function UploadScreen({ onBack, onReady, onSkip }: UploadScreenProps) {
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ProcessedImage | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  /**
   * The original file is what becomes the pet. We only check that the browser
   * can actually store it, and fall back to a smaller lossless copy if not.
   */
  const confirm = useCallback(
    async (image: ProcessedImage) => {
      setBusy(true);
      try {
        const fitted = await fitImageForStorage(image.dataUrl);
        sound.play('select');

        // Storage problems must never block play: fall back to showing the
        // original in memory for this session rather than refusing the upload.
        if (fitted.failed || fitted.ephemeral) {
          onReady(
            image.dataUrl,
            fitted.failed
              ? "Your browser has no room to save pictures, so your Bull's art will only last while this tab is open. Free up space, then re-add it from Menu → Settings."
              : "This browser can't save data, so your Bull will only live while this tab is open.",
          );
          return;
        }

        onReady(
          fitted.dataUrl,
          fitted.downscaled
            ? 'Your browser could not store the full-size file, so a smaller lossless copy of your Bull is saved instead.'
            : null,
        );
      } catch {
        setError("That image couldn't be prepared. Please try another file.");
        sound.play('error');
      } finally {
        setBusy(false);
      }
    },
    [onReady],
  );

  const handleFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const processed = await processImageFile(file);
      setPreview(processed);
      sound.play('success');
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof ImageError
          ? err.message
          : "That image couldn't be processed. Please try another file.",
      );
      sound.play('error');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }, []);

  return (
    <div className="landing">
      <Logo small showSub={false} />

      <div className="panel">
        <h2 className="panel__title">Upload your Bull</h2>

        {!preview ? (
          <>
            <div
              className={`dropzone${dragging ? ' dropzone--active' : ''}`}
              role="button"
              tabIndex={0}
              aria-label="Choose or drop your Bulltoshi image"
              aria-busy={busy}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFile(e.dataTransfer.files?.[0]);
              }}
            >
              <span className="dropzone__icon" aria-hidden="true">
                {busy ? '⏳' : '🐂'}
              </span>
              <p className="dropzone__title">
                {busy ? 'Reading image...' : 'Drop your Bulltoshi here'}
              </p>
              <p className="dropzone__hint">
                or tap to choose an image
                <br />
                PNG · JPG · WEBP · up to 10MB
                <br />
                Transparent PNGs look great.
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              className="sr-only"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </>
        ) : (
          <div className="preview">
            <div className="preview__frame">
              <img
                className={`preview__img${
                  Math.max(preview.width, preview.height) <= 192 ? ' preview__img--pixel' : ''
                }`}
                src={preview.dataUrl}
                alt="Your uploaded Bulltoshi"
              />
            </div>
            <p className="note" style={{ textAlign: 'center' }}>
              {preview.width}×{preview.height}px ·{' '}
              {preview.hasTransparency ? 'transparent background' : 'solid background'} ·{' '}
              {Math.max(1, Math.round(preview.bytes / 1024))}KB
              <br />
              Your original file is used as-is — nothing is redrawn or re-encoded.
            </p>
            <div style={{ display: 'grid', gap: 8, width: '100%' }}>
              <button
                type="button"
                className="btn btn--primary btn--block"
                disabled={busy}
                onClick={() => void confirm(preview)}
              >
                Looks Good →
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--block"
                onClick={() => {
                  sound.play('back');
                  setPreview(null);
                }}
              >
                Choose a different image
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="error-msg" role="alert" style={{ marginTop: 12 }}>
            <span aria-hidden="true">⚠️</span> {error}
          </p>
        )}
      </div>

      <p className="note" style={{ textAlign: 'center' }}>
        🔒 Your image stays exactly as you uploaded it and never leaves your device. No wallet
        connection is required — ever.
      </p>

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className="btn btn--ghost"
          style={{ flex: 1 }}
          onClick={() => {
            sound.play('back');
            onBack();
          }}
        >
          ← Back
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          style={{ flex: 1 }}
          onClick={() => {
            sound.play('select');
            onSkip();
          }}
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}
