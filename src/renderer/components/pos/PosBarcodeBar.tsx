import { forwardRef, memo, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Infinity as InfinityIcon,
  PackagePlus,
  ScanBarcode,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { formatDzd } from '../../utils/format';

export interface BarcodeSuggestion {
  id: string;
  kind: 'product' | 'plan' | 'member';
  name: string;
  subtitle?: string;
  code?: string;
  price?: number;
  stockQty?: number;
  isService?: boolean;
  ref: unknown;
}

interface PosBarcodeBarProps {
  value: string;
  onChange: (v: string) => void;
  onSubmitExactOrPick: (raw: string, picked: BarcodeSuggestion | null) => void;
  suggestions: BarcodeSuggestion[];
  onPickSuggestion: (s: BarcodeSuggestion) => void;
  missingBarcode: string;
  onCreateMissingBarcode: (code: string) => void;
  pendingQty: number | null;
  onSetPendingQty: (qty: number | null) => void;
  hasCartItems: boolean;
  onMultiplyLastItem: () => void;
}

const QTY_PREFIX_ONLY_RE = /^(\d{1,4})\s*[*×]$/;

export const PosBarcodeBar = memo(
  forwardRef<HTMLInputElement, PosBarcodeBarProps>(function PosBarcodeBar(
    {
      value,
      onChange,
      onSubmitExactOrPick,
      suggestions,
      onPickSuggestion,
      missingBarcode,
      onCreateMissingBarcode,
      pendingQty,
      onSetPendingQty,
      hasCartItems,
      onMultiplyLastItem,
    },
    inputRef
  ) {
    const { isRtl } = useLocale();
    const [open, setOpen] = useState(false);
    const [activeIdx, setActiveIdx] = useState(0);
    const [qtyOpen, setQtyOpen] = useState(false);
    const [qtyDraft, setQtyDraft] = useState('');
    const qtyInputRef = useRef<HTMLInputElement>(null);

    const focusMain = () => {
      if (inputRef && typeof inputRef !== 'function') {
        inputRef.current?.focus({ preventScroll: true });
      }
    };

    useEffect(() => {
      if (qtyOpen) {
        setQtyDraft(pendingQty && pendingQty > 1 ? String(pendingQty) : '');
        requestAnimationFrame(() => qtyInputRef.current?.focus());
      }
    }, [qtyOpen, pendingQty]);

    const showDropdown = open && value.trim().length > 0 && suggestions.length > 0;

    const commitQtyPicker = () => {
      const parsed = Math.round(Number(qtyDraft));
      if (Number.isFinite(parsed) && parsed >= 1) {
        onSetPendingQty(Math.min(9999, parsed));
      } else {
        onSetPendingQty(null);
      }
      setQtyOpen(false);
      focusMain();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (showDropdown) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveIdx((i) => (i + 1) % suggestions.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setOpen(false);
          return;
        }
      }
      if (e.key === 'Escape' && pendingQty) {
        e.preventDefault();
        onSetPendingQty(null);
        return;
      }
      if (e.key === '*' || e.key === '×' || e.nativeEvent.code === 'NumpadMultiply') {
        const trimmed = value.trim();
        const numMatch = /^\d{1,4}$/.exec(trimmed);
        if (numMatch) {
          const parsed = Math.max(1, Math.min(9999, Number(numMatch[0])));
          e.preventDefault();
          onSetPendingQty(parsed);
          onChange('');
          setActiveIdx(0);
          setOpen(false);
          return;
        }
        if (!trimmed) {
          e.preventDefault();
          if (hasCartItems) onMultiplyLastItem();
          else setQtyOpen(true);
          return;
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const picked = showDropdown ? suggestions[activeIdx] : null;
        onSubmitExactOrPick(value, picked);
        setActiveIdx(0);
        setOpen(false);
      }
    };

    return (
      <div className="shrink-0 space-y-2">
        <div className="relative flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 cb-muted ${
                isRtl ? 'right-3.5' : 'left-3.5'
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              autoComplete="off"
              spellCheck={false}
              value={value}
              onChange={(e) => {
                const nextVal = e.target.value;
                const prefixMatch = QTY_PREFIX_ONLY_RE.exec(nextVal.trim());
                if (prefixMatch) {
                  const parsed = Math.max(1, Math.min(9999, Number(prefixMatch[1])));
                  onSetPendingQty(parsed);
                  onChange('');
                  setActiveIdx(0);
                  setOpen(false);
                  return;
                }
                onChange(nextVal);
                setActiveIdx(0);
                setOpen(true);
              }}
              onFocus={() => {
                if (value.trim()) setOpen(true);
              }}
              onBlur={() => window.setTimeout(() => setOpen(false), 150)}
              onKeyDown={handleKeyDown}
              placeholder={
                pendingQty && pendingQty > 1
                  ? isRtl
                    ? `الكمية المضاعفة ×${pendingQty} — امسح الباركود أو اكتب اسم المنتج`
                    : `Multiplier ×${pendingQty} — scan barcode or type product`
                  : isRtl
                    ? 'مربع الباركود — امسح بطاقة المشترك أو منتج، أو اكتب 5* ثم الباركود'
                    : 'Scan member card / product barcode, or type 5* then barcode'
              }
              aria-label={isRtl ? 'مربع الباركود' : 'Barcode input'}
              data-pos-barcode="1"
              data-testid="pos-scan-input"
              className={`cb-input min-h-12 h-12 text-sm font-medium sm:text-base ${
                isRtl ? 'pr-10 pl-11' : 'pl-10 pr-11'
              }`}
              autoFocus
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={focusMain}
              title={isRtl ? 'تركيز فوري على قارئ الباركود' : 'Focus barcode scanner'}
              aria-label={isRtl ? 'تركيز على الباركود' : 'Focus scanner'}
              className={`absolute top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--cb-primary)] transition-colors hover:bg-[var(--cb-well)] ${
                isRtl ? 'left-2' : 'right-2'
              }`}
            >
              <ScanBarcode className="h-5 w-5" strokeWidth={1.75} />
            </button>

            {showDropdown && (
              <div
                role="listbox"
                aria-label="نتائج البحث السريع"
                className="cb-float absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl p-1.5"
              >
                {suggestions.map((s, idx) => {
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onPickSuggestion(s);
                        setOpen(false);
                        setActiveIdx(0);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-xs transition-colors sm:text-sm ${
                        active
                          ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]'
                          : 'hover:bg-[var(--cb-surface-2)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[var(--cb-text)]">{s.name}</p>
                        <p className="flex flex-wrap items-center gap-2 text-xs cb-muted">
                          {s.code && (
                            <span className="font-mono" dir="ltr">
                              {s.code}
                            </span>
                          )}
                          {s.subtitle && <span>{s.subtitle}</span>}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end">
                        {s.kind === 'member' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--cb-up-soft)] px-2 py-0.5 text-xs font-bold text-[var(--cb-up)]">
                            <UserCheck className="h-3.5 w-3.5" />
                            {isRtl ? 'ربط مشترك' : 'Link'}
                          </span>
                        ) : (
                          <>
                            <span className="font-bold text-[var(--cb-primary)] tabular-nums">
                              {formatDzd(s.price ?? 0)}
                            </span>
                            {s.kind === 'plan' ? (
                              <span className="inline-flex items-center gap-0.5 text-xs cb-muted">
                                <InfinityIcon className="h-3 w-3" /> {isRtl ? 'اشتراك' : 'Plan'}
                              </span>
                            ) : (
                              <span
                                className={`text-xs font-semibold tabular-nums ${
                                  (s.stockQty ?? 0) <= 0 ? 'text-[var(--cb-down)]' : 'text-[var(--cb-up)]'
                                }`}
                              >
                                {(s.stockQty ?? 0) <= 0
                                  ? isRtl
                                    ? 'نافد'
                                    : 'Out'
                                  : isRtl
                                    ? `متاح ${s.stockQty}`
                                    : `${s.stockQty} left`}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Compact Multiply (×) Quantity Button / Active Multiplier Badge */}
          {qtyOpen ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitQtyPicker();
              }}
              className="flex shrink-0 items-center gap-1"
            >
              <input
                ref={qtyInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={qtyDraft}
                onChange={(e) => setQtyDraft(e.target.value.replace(/[^\d]/g, ''))}
                onBlur={commitQtyPicker}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setQtyOpen(false);
                    focusMain();
                  }
                }}
                placeholder={isRtl ? 'الكمية' : 'Qty'}
                aria-label={isRtl ? 'الكمية القادمة (ضرب)' : 'Next scan multiplier'}
                className="cb-input h-12 w-16 text-center text-sm font-bold text-[var(--cb-primary)] tabular-nums"
              />
            </form>
          ) : pendingQty && pendingQty > 1 ? (
            <div className="flex h-12 shrink-0 items-center overflow-hidden rounded-lg border border-[var(--cb-primary)] bg-[var(--cb-primary)] text-white">
              <button
                type="button"
                onClick={() => setQtyOpen(true)}
                title={isRtl ? 'تعديل الكمية المضاعفة (*)' : 'Edit multiplier (*)'}
                className="flex h-full items-center px-3 font-mono text-sm font-bold tabular-nums hover:opacity-90"
                dir="ltr"
              >
                ×{pendingQty}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetPendingQty(null);
                  focusMain();
                }}
                title={isRtl ? 'إلغاء الضرب (العودة إلى ×1)' : 'Clear multiplier'}
                aria-label={isRtl ? 'إلغاء الكمية المضاعفة' : 'Clear multiplier'}
                className="flex h-full items-center border-s border-white/25 px-2 hover:opacity-80"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setQtyOpen(true)}
              title={isRtl ? 'ضرب الكمية (*) — حدد الكمية قبل المسح' : 'Multiply qty (*)'}
              aria-label={isRtl ? 'ضرب الكمية' : 'Multiply quantity'}
              className="cb-btn h-12 w-12 shrink-0 p-0 font-mono text-base font-bold"
              dir="ltr"
            >
              ×
            </button>
          )}
        </div>

        {missingBarcode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--cb-down)]/25 bg-[var(--cb-down-soft)] px-3.5 py-2 text-xs text-[var(--cb-down)]">
            <span className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              {isRtl ? 'الباركود' : 'Barcode'}{' '}
              <strong className="font-mono" dir="ltr">
                {missingBarcode}
              </strong>{' '}
              {isRtl ? 'غير مسجل في النظام.' : 'not found.'}
            </span>
            <button
              type="button"
              onClick={() => onCreateMissingBarcode(missingBarcode)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-2.5 py-1 text-xs font-bold text-[var(--cb-primary)] hover:bg-[var(--cb-surface-2)]"
            >
              <PackagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              {isRtl ? 'إضافة سريعة (F5)' : 'Quick Add (F5)'}
            </button>
          </div>
        )}
      </div>
    );
  })
);
