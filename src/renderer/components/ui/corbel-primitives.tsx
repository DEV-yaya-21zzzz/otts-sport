import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';

export const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
}: {
  items: Array<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
  small?: boolean;
}) {
  const { isRtl } = useLocale();
  const i = Math.max(0, items.findIndex((x) => x.id === value));
  const dirMultiplier = isRtl ? -1 : 1;

  return (
    <div
      role="tablist"
      aria-label={label}
      className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-lg p-[3px]"
    >
      <span
        className="pointer-events-none absolute inset-y-[3px] start-[3px]"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-md bg-[var(--cb-surface)] shadow-sm"
          initial={false}
          animate={{ x: `${i * 100 * dirMultiplier}%` }}
          transition={{ duration: 0.25, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center whitespace-nowrap rounded-md font-semibold transition-colors ${
              small ? 'h-7 px-3 text-xs' : 'h-8 px-4 text-[13px]'
            } ${on ? 'text-[var(--cb-text)]' : 'cb-muted hover:text-[var(--cb-text)]'}`}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  on,
  onChange,
  label,
  disabled = false,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  const { isRtl } = useLocale();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 flex-none items-center rounded-full p-[3px] transition-colors duration-200 disabled:opacity-50 ${
        on ? 'bg-[var(--cb-primary)]' : 'bg-[var(--cb-line-2)]'
      }`}
    >
      <motion.span
        aria-hidden="true"
        className="block h-[18px] w-[18px] rounded-full bg-white shadow-sm"
        initial={false}
        animate={{ x: on ? (isRtl ? -20 : 20) : 0 }}
        transition={{ duration: 0.2, ease: BACK }}
      />
    </button>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { isRtl } = useLocale();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div
            className="absolute inset-0 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={`cb-float absolute bottom-0 top-0 flex w-[min(440px,100vw)] flex-col overflow-hidden ${
              isRtl ? 'left-0 border-r' : 'right-0 border-l'
            }`}
            initial={{ x: isRtl ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? '-100%' : '100%' }}
            transition={{ duration: 0.24, ease: EXPO }}
          >
            <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-5 py-4">
              <h2 className="text-base font-bold text-[var(--cb-text)]">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="cb-scroll flex-1 space-y-4 overflow-y-auto p-5">{children}</div>
            {footer && (
              <div className="flex items-center justify-end gap-2 border-t border-[var(--cb-line)] px-5 py-3.5">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ActionDialog({
  open,
  title,
  description,
  label,
  defaultValue = '',
  inputType = 'text',
  confirmText,
  cancelText,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  label: string;
  defaultValue?: string;
  inputType?: 'text' | 'number';
  confirmText: string;
  cancelText: string;
  danger?: boolean;
  onConfirm: (value: string) => void;
  onClose: () => void;
}) {
  const [val, setVal] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setVal(defaultValue);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open, defaultValue]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <motion.div
            className="absolute inset-0 bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => {
              e.preventDefault();
              onConfirm(val);
            }}
            className="cb-float relative w-full max-w-md rounded-2xl p-6"
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 4 }}
            transition={{ duration: 0.18, ease: BACK }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--cb-text)]">{title}</h3>
                {description && <p className="cb-muted mt-1 text-xs">{description}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
              >
                <X size={16} />
              </button>
            </div>
            <label className="mt-4 block">
              <span className="cb-muted mb-1.5 block text-xs font-semibold">{label}</span>
              <input
                ref={inputRef}
                type={inputType}
                value={val}
                onChange={(e) => setVal(e.target.value)}
                className="cb-input"
                dir={inputType === 'number' ? 'ltr' : undefined}
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="cb-btn cb-btn-ghost cb-btn-sm">
                {cancelText}
              </button>
              <button
                type="submit"
                className={`cb-btn cb-btn-sm ${
                  danger ? 'border-red-700 bg-red-700 text-white hover:bg-red-800' : 'cb-btn-sport'
                }`}
              >
                {confirmText}
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ToastStack({ toasts }: { toasts: Array<{ id: number; text: string }> }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-3 bottom-5 z-[90] grid justify-items-center gap-2"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            className="pointer-events-auto flex max-w-[min(420px,calc(100vw-32px))] items-center gap-2.5 rounded-xl bg-[var(--cb-pill)] px-4 py-2.5 text-[13px] font-semibold text-[var(--cb-on-pill)] shadow-[var(--cb-shadow-pop)]"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.2, ease: BACK }}
          >
            <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            <span>{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
