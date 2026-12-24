import { ArrowLeft, ArrowRight, RotateCcw, Upload, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { MAX_MEDIA_FILE_BYTES, validateMediaFileCandidate } from '../lib/reviewHelpers';

export interface StagedMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  error: string | null;
  uploading: boolean;
  progress: number;
}

export interface MediaDropzoneProps {
  label?: string;
  hint?: string;
  multiple?: boolean;
  disabled?: boolean;
  maxBytes?: number;
  allowReorder?: boolean;
  /** Called only when admin explicitly confirms upload (or clicks Retry on a failed item). */
  onUploadFile: (file: File, onProgress: (pct: number) => void) => Promise<void>;
  /** Optional callback once a batch completes successfully. */
  onBatchComplete?: (uploadedCount: number, failedCount: number) => void;
  /** Compact variant for narrow sidebars like Storage Management. */
  compact?: boolean;
  /** Optional label for the confirm button. */
  confirmLabel?: string;
}

export function MediaDropzone({
  label = 'Drag & drop image here, or browse',
  hint = 'JPEG, PNG, WEBP, or AVIF · Max 10 MB per file',
  multiple = false,
  disabled = false,
  maxBytes = MAX_MEDIA_FILE_BYTES,
  allowReorder = false,
  onUploadFile,
  onBatchComplete,
  compact = false,
  confirmLabel,
}: MediaDropzoneProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadLockRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [items, setItems] = useState<StagedMediaItem[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const itemsRef = useRef<StagedMediaItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Revoke object URLs on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => {
        if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      });
    };
  }, []);

  const stageFiles = (incoming: FileList | File[]) => {
    if (disabled || batchBusy) return;
    setValidationError(null);
    const arr = Array.from(incoming || []);
    if (arr.length === 0) return;

    const chosen = multiple ? arr : [arr[0]];
    const errors: string[] = [];
    const nextStaged: StagedMediaItem[] = [];

    for (const file of chosen) {
      const err = validateMediaFileCandidate(file, maxBytes);
      if (err) {
        errors.push(err);
        continue;
      }
      const sig = `${file.name}-${file.size}-${file.lastModified}`;
      const isDuplicate = items.some((x) => x.id === sig) || nextStaged.some((x) => x.id === sig);
      if (isDuplicate) continue;
      nextStaged.push({
        id: sig,
        file,
        previewUrl: URL.createObjectURL(file),
        error: null,
        uploading: false,
        progress: 0,
      });
    }

    if (errors.length > 0) {
      setValidationError(errors.join(' '));
    }
    if (nextStaged.length === 0) return;

    if (!multiple) {
      // Replace previous staged item cleanly
      items.forEach((it) => {
        if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      });
      setItems(nextStaged);
    } else {
      setItems((prev) => [...prev, ...nextStaged]);
    }
  };

  const removeItem = (id: string) => {
    if (batchBusy) return;
    setItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    if (batchBusy) return;
    setItems((prev) => {
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const clearAll = () => {
    if (batchBusy) return;
    items.forEach((it) => {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
    });
    setItems([]);
    setValidationError(null);
  };

  const uploadSingleInternal = async (item: StagedMediaItem): Promise<boolean> => {
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, uploading: true, error: null, progress: 0 } : x))
    );
    try {
      await onUploadFile(item.file, (pct) => {
        setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, progress: pct } : x)));
      });
      setItems((prev) => {
        const found = prev.find((x) => x.id === item.id);
        if (found?.previewUrl) URL.revokeObjectURL(found.previewUrl);
        return prev.filter((x) => x.id !== item.id);
      });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, uploading: false, error: msg } : x))
      );
      return false;
    }
  };

  const handleConfirmUploadAll = async () => {
    if (disabled || batchBusy || uploadLockRef.current || items.length === 0) return;
    uploadLockRef.current = true;
    setBatchBusy(true);
    setValidationError(null);
    let uploadedCount = 0;
    let failedCount = 0;
    try {
      const snapshot = [...items];
      for (const item of snapshot) {
        const ok = await uploadSingleInternal(item);
        if (ok) uploadedCount += 1;
        else failedCount += 1;
      }
      onBatchComplete?.(uploadedCount, failedCount);
    } finally {
      uploadLockRef.current = false;
      setBatchBusy(false);
    }
  };

  const handleRetryItem = async (id: string) => {
    if (disabled || batchBusy || uploadLockRef.current) return;
    const item = items.find((x) => x.id === id);
    if (!item) return;
    uploadLockRef.current = true;
    setBatchBusy(true);
    try {
      const ok = await uploadSingleInternal(item);
      onBatchComplete?.(ok ? 1 : 0, ok ? 0 : 1);
    } finally {
      uploadLockRef.current = false;
      setBatchBusy(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !batchBusy) setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled || batchBusy) return;
    if (e.dataTransfer?.files?.length) {
      stageFiles(e.dataTransfer.files);
    }
  };

  const formatKbOrMb = (bytes: number) =>
    bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(bytes / 1024)} KB`;

  return (
    <div className="space-y-2.5">
      <div
        role="button"
        tabIndex={disabled || batchBusy ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled || batchBusy}
        onClick={() => {
          if (!disabled && !batchBusy) fileInputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (disabled || batchBusy) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center border border-dashed text-center transition-colors outline-none focus-visible:border-[#d8c39a] ${
          compact ? 'px-3 py-4' : 'px-4 py-5'
        } ${
          disabled || batchBusy
            ? 'cursor-not-allowed border-[rgba(243,237,226,0.12)] bg-[#111114] opacity-55'
            : dragging
            ? 'cursor-copy border-[#d8c39a] bg-[rgba(216,195,154,0.12)]'
            : 'cursor-pointer border-[rgba(216,195,154,0.34)] bg-[#121216] hover:border-[#d8c39a] hover:bg-[rgba(216,195,154,0.05)]'
        }`}
      >
        <Upload size={compact ? 16 : 18} className="text-[#d8c39a]" aria-hidden="true" />
        <p className={`m-0 mt-1.5 font-medium text-[#f3ede2] ${compact ? 'text-[11.5px]' : 'text-[12.5px]'}`}>
          {dragging ? 'Drop image to stage for upload' : label}
        </p>
        <p className="m-0 mt-0.5 text-[10.5px] text-[#8f887b]">{hint}</p>
        <input
          id={inputId}
          ref={fileInputRef}
          type="file"
          multiple={multiple}
          disabled={disabled || batchBusy}
          accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={(e) => {
            if (e.target.files?.length) stageFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
        />
      </div>

      {validationError && (
        <p role="alert" className="m-0 border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11.5px] text-rose-200">
          {validationError}
        </p>
      )}

      {items.length > 0 && (
        <div className="space-y-2 border border-[rgba(216,195,154,0.24)] bg-[#0f0f11] p-3">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold uppercase tracking-[0.12em] text-[#d8c39a]">
              Ready to Upload ({items.length})
            </span>
            {!batchBusy && (
              <button
                type="button"
                onClick={clearAll}
                className="cursor-pointer border-0 bg-transparent p-0 text-[10.5px] uppercase tracking-[0.1em] text-[#a69e90] hover:text-[#f3ede2]"
              >
                Clear
              </button>
            )}
          </div>

          <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'}`}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`relative border p-2 ${
                  item.error ? 'border-rose-500/45 bg-rose-500/5' : 'border-[rgba(243,237,226,0.14)] bg-[#141418]'
                }`}
              >
                <div className={`overflow-hidden bg-[#0b0b0d] ${compact ? 'h-24 w-full' : 'aspect-[4/5] w-full'}`}>
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="m-0 mt-1.5 truncate text-[10.5px] text-[#f3ede2]" title={item.file.name}>
                  {item.file.name}
                </p>
                <p className="m-0 text-[9.5px] text-[#8f887b] tabular-nums">
                  {formatKbOrMb(item.file.size)}
                </p>

                {item.uploading && (
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 w-full overflow-hidden bg-[#1e1e25]">
                      <div
                        className="h-full bg-[#d8c39a] transition-all duration-150"
                        style={{ width: `${Math.max(4, item.progress)}%` }}
                      />
                    </div>
                    <p className="m-0 text-[9.5px] text-[#d8c39a] tabular-nums">
                      Uploading {item.progress}%
                    </p>
                  </div>
                )}

                {item.error && !item.uploading && (
                  <div className="mt-1.5 space-y-1">
                    <p className="m-0 text-[10px] leading-snug text-rose-300">{item.error}</p>
                    <button
                      type="button"
                      onClick={() => handleRetryItem(item.id)}
                      className="inline-flex cursor-pointer items-center gap-1 border border-amber-400/50 bg-amber-400/10 px-2 py-0.5 text-[9.5px] uppercase tracking-[0.08em] text-amber-200"
                    >
                      <RotateCcw size={10} /> Retry
                    </button>
                  </div>
                )}

                {!item.uploading && (
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    {allowReorder && items.length > 1 ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItem(idx, -1)}
                          aria-label={`Move ${item.file.name} earlier`}
                          className="cursor-pointer border border-[rgba(243,237,226,0.16)] bg-transparent p-1 text-[#c7c0b3] disabled:opacity-30"
                        >
                          <ArrowLeft size={10} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === items.length - 1}
                          onClick={() => moveItem(idx, 1)}
                          aria-label={`Move ${item.file.name} later`}
                          className="cursor-pointer border border-[rgba(243,237,226,0.16)] bg-transparent p-1 text-[#c7c0b3] disabled:opacity-30"
                        >
                          <ArrowRight size={10} />
                        </button>
                      </div>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.file.name} before upload`}
                      className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[10px] text-rose-300 hover:text-rose-200"
                    >
                      <X size={11} /> Remove
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={batchBusy || disabled}
            onClick={handleConfirmUploadAll}
            className="btn-champagne inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-50"
          >
            <Upload size={13} />
            <span>
              {batchBusy
                ? 'Uploading...'
                : confirmLabel || `Confirm & Upload ${items.length} Image${items.length === 1 ? '' : 's'}`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
