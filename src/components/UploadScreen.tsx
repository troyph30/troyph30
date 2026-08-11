import { useCallback, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { ImageError, processImageFile, type ProcessedImage } from '../game/image';
import { fitImageForStorage } from '../game/storage';
import { DeviceShell } from './DeviceShell';
import { Icon } from './Icon';

interface UploadScreenProps {
  onBack: () => void;
  /** Receives the artwork exactly as it will be stored, plus any storage notice. */
  onReady: (dataUrl: string, notice: string | null) => void;
  /** Lets players start without a picture if their file keeps failing. */
  onSkip: () => void;
}

/** Loading the cartridge: the screen itself is the slot. */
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
              ? "No room to save pictures in this browser, so your Bull's art will only last while this tab is open. Free up space, then re-add it from Menu → Settings."
              : "This browser can't save data, so your Bull will only live while this tab is open.",
          );
          return;
        }

        onReady(
          fitted.dataUrl,
          fitted.downscaled
            ? 'The full-size file would not fit, so a smaller lossless copy of your Bull was saved instead.'
            : null,
        );
      } catch {
        setError('COULD NOT PREPARE THAT IMAGE. TRY ANOTHER FILE.');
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
        (err instanceof ImageError
          ? err.message
          : "That image couldn't be processed. Please try another file."
        ).toUpperCase(),
      );
      sound.play('error');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }, []);

  const pixelPreview = preview && Math.max(preview.width, preview.height) <= 192;

  const screen = preview ? (
    <div className="preview">
      <div className="preview__frame">
        <img
          className={`preview__img${pixelPreview ? ' preview__img--pixel' : ''}`}
          src={preview.dataUrl}
          alt="Your uploaded Bulltoshi"
        />
      </div>
      <p className="preview__meta">
        {preview.width}×{preview.height} ·{' '}
        {preview.hasTransparency ? 'TRANSPARENT' : 'SOLID BG'} ·{' '}
        {Math.max(1, Math.round(preview.bytes / 1024))}KB
        <br />
        ORIGINAL FILE — NOT RE-ENCODED
      </p>
      {error && <p className="lcd-error" role="alert">{error}</p>}
    </div>
  ) : (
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
        <Icon name={busy ? 'cart-slot' : 'upload'} size={22} />
        <p className="dropzone__title">{busy ? 'READING...' : 'DROP YOUR BULL'}</p>
        <p className="dropzone__hint">
          OR TAP TO CHOOSE
          <br />
          PNG · JPG · WEBP · MAX 10MB
          <br />
          STAYS ON YOUR DEVICE
        </p>
        {error && <p className="lcd-error" role="alert">{error}</p>}
      </div>
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
    </>
  );

  return (
    <DeviceShell
      legend="LOAD BULL"
      screen={screen}
      controls={
        preview ? (
          <div className="keys">
            <button
              type="button"
              className="key key--half"
              disabled={busy}
              onClick={() => {
                sound.play('back');
                setPreview(null);
              }}
            >
              <Icon name="chevron" size={13} />
              <span className="key__label">Retry</span>
            </button>
            <button
              type="button"
              className="key key--half"
              disabled={busy}
              onClick={() => void confirm(preview)}
            >
              <Icon name="tag" size={13} />
              <span className="key__label">Looks Good</span>
            </button>
          </div>
        ) : (
          <div className="keys">
            <button
              type="button"
              className="key key--wide"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              <Icon name="image" size={14} />
              <span className="key__label">Choose Image</span>
            </button>
          </div>
        )
      }
      footer={
        <>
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
          <button
            type="button"
            className="pill"
            onClick={() => {
              sound.play('select');
              onSkip();
            }}
          >
            Skip for now
          </button>
        </>
      }
    />
  );
}
