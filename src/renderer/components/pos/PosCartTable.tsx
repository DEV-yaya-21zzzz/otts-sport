import { memo, useEffect, useRef, useState } from 'react';
import {
  Check,
  Infinity as InfinityIcon,
  Minus,
  Pencil,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import type { PosItemKind } from '../../../shared/types';
import { useLocale } from '../../context/LocaleContext';
import { formatDzd } from '../../utils/format';
import type { PosCartLine } from '../../utils/posStore';

const KIND_LABELS: Record<PosItemKind, { ar: string; en: string }> = {
  product: { ar: 'منتج', en: 'Product' },
  session: { ar: 'حصة', en: 'Session' },
  service: { ar: 'خدمة', en: 'Service' },
  subscription: { ar: 'اشتراك', en: 'Plan' },
  card: { ar: 'بطاقة', en: 'Card' },
};

function CartQtyInput({
  lineKey,
  name,
  quantity,
  onSelectRow,
  onSetQty,
  onOpenMultiply,
  onRefocusBarcode,
}: {
  lineKey: string;
  name: string;
  quantity: number;
  onSelectRow: (k: string) => void;
  onSetQty: (k: string, qty: number) => boolean;
  onOpenMultiply: (k: string) => void;
  onRefocusBarcode: () => void;
}) {
  const [draft, setDraft] = useState(String(quantity));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(quantity));
  }, [quantity, focused]);

  const commit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(String(quantity));
      return;
    }
    const parsed = Math.round(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDraft(String(quantity));
      return;
    }
    if (parsed !== quantity) {
      const ok = onSetQty(lineKey, parsed);
      if (!ok) setDraft(String(quantity));
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        onSelectRow(lineKey);
        e.target.select();
      }}
      onDoubleClick={() => onOpenMultiply(lineKey)}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === '*' || e.key === '×' || e.nativeEvent.code === 'NumpadMultiply') {
          e.preventDefault();
          onOpenMultiply(lineKey);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          setFocused(false);
          onRefocusBarcode();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setDraft(String(quantity));
          setFocused(false);
          onRefocusBarcode();
        }
      }}
      title="اضغط * لتحديد الكمية بسرعة"
      aria-label={`كمية ${name}`}
      className="cb-input h-8 w-12 px-1 text-center text-xs font-bold tabular-nums"
    />
  );
}

interface PosCartTableProps {
  cart: PosCartLine[];
  flashKey: string | null;
  selectedKey: string | null;
  onSelectRow: (k: string) => void;
  onChangeQty: (k: string, delta: number) => void;
  onSetQty: (k: string, qty: number) => boolean;
  onSetPrice: (k: string, price: number) => void;
  onRemove: (k: string) => void;
  onOpenMultiply: (k: string) => void;
  onRefocusBarcode: () => void;
}

export const PosCartTable = memo(function PosCartTable({
  cart,
  flashKey,
  selectedKey,
  onSelectRow,
  onChangeQty,
  onSetQty,
  onSetPrice,
  onRemove,
  onOpenMultiply,
  onRefocusBarcode,
}: PosCartTableProps) {
  const { isRtl } = useLocale();
  const [editingPriceKey, setEditingPriceKey] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState('');
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  const selectedIdx = cart.findIndex((l) => l.key === selectedKey);

  useEffect(() => {
    if (!selectedKey) return;
    const el = rowRefs.current[selectedKey];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedKey, cart.length]);

  const startPriceEdit = (line: PosCartLine) => {
    setEditingPriceKey(line.key);
    setDraftPrice(String(line.unit_price));
  };

  const commitPriceEdit = (line: PosCartLine) => {
    const num = Number(draftPrice);
    if (Number.isFinite(num) && num >= 0) {
      onSetPrice(line.key, Math.round(num));
    }
    setEditingPriceKey(null);
    onRefocusBarcode();
  };

  return (
    <div className="cb-pane flex min-h-[220px] flex-1 flex-col overflow-hidden">
      {cart.length === 0 ? (
        <div className="flex h-full min-h-[220px] flex-1 flex-col items-center justify-center gap-2 p-6 text-center cb-muted">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--cb-line)] bg-[var(--cb-surface-2)]">
            <ShoppingCart className="h-6 w-6 text-[var(--cb-primary)]" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-semibold text-[var(--cb-text)]">
            {isRtl ? 'لا توجد عناصر في الفاتورة الحالية' : 'Cart is empty'}
          </p>
          <p className="max-w-xs text-xs leading-relaxed">
            {isRtl
              ? 'امسح الباركود أو بطاقة المشترك أعلاه، أو اختر أي خدمة أو اشتراك أو منتج من القائمة اليسرى'
              : 'Scan a barcode or member card above, or pick any service, plan, or product from the panel'}
          </p>
        </div>
      ) : (
        <>
          <div className="cb-scroll min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[460px] border-collapse text-start">
              <thead className="sticky top-0 z-10 border-b border-[var(--cb-line)] bg-[var(--cb-surface-2)] text-xs font-semibold cb-muted">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 text-start">
                    {isRtl ? 'المنتج / الخدمة' : 'Item'}
                  </th>
                  <th scope="col" className="w-28 px-2 py-2.5 text-end">
                    {isRtl ? 'السعر' : 'Price'}
                  </th>
                  <th scope="col" className="w-32 px-2 py-2.5 text-center">
                    {isRtl ? 'الكمية' : 'Qty'}
                  </th>
                  <th scope="col" className="w-28 px-2 py-2.5 text-end">
                    {isRtl ? 'الإجمالي' : 'Total'}
                  </th>
                  <th scope="col" className="w-11 px-2 py-2.5 text-center">
                    <span className="sr-only">{isRtl ? 'إزالة' : 'Remove'}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-line)] text-sm">
                {cart.map((l) => {
                  const isFlashing = flashKey === l.key;
                  const isSelected = selectedKey === l.key;
                  const isFlexible = Boolean(l.is_service || l.kind !== 'product');
                  const isEditing = editingPriceKey === l.key;

                  return (
                    <tr
                      key={l.key}
                      ref={(node) => {
                        rowRefs.current[l.key] = node;
                      }}
                      data-cart-row="1"
                      aria-selected={isSelected}
                      onClick={() => onSelectRow(l.key)}
                      className={`cursor-pointer transition-colors duration-150 ${
                        isFlashing || isSelected
                          ? 'bg-[var(--cb-primary-soft)]'
                          : 'hover:bg-[var(--cb-surface-2)]/70'
                      }`}
                    >
                      {/* Name + kind badge (NO image — matches ERP-OTTS-VII) */}
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="line-clamp-1 font-semibold text-[var(--cb-text)]">
                            {l.label}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--cb-primary)]/25 bg-[var(--cb-primary-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--cb-primary)]">
                            {isFlexible && <InfinityIcon className="h-3 w-3" strokeWidth={1.75} />}
                            {isRtl ? KIND_LABELS[l.kind].ar : KIND_LABELS[l.kind].en}
                          </span>
                        </div>
                        {l.barcode && (
                          <div className="mt-0.5 text-start">
                            <span className="font-mono text-xs cb-faint" dir="ltr">
                              {l.barcode}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Unit Price (inline editable for flexible gym items) */}
                      <td className="px-2 py-2.5 text-end">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-1">
                            <input
                              type="number"
                              min="0"
                              autoFocus
                              value={draftPrice}
                              onChange={(e) => setDraftPrice(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitPriceEdit(l);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingPriceKey(null);
                                  onRefocusBarcode();
                                }
                              }}
                              onBlur={() => commitPriceEdit(l)}
                              className="cb-input h-8 w-20 px-2 text-end text-xs font-bold tabular-nums"
                            />
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                commitPriceEdit(l);
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--cb-primary)] text-white"
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={2} />
                            </button>
                          </div>
                        ) : isFlexible ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startPriceEdit(l);
                            }}
                            title={isRtl ? 'اضغط لتعديل السعر لهذه الفاتورة' : 'Edit price'}
                            className="inline-flex items-center justify-end gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium text-[var(--cb-text)] tabular-nums hover:bg-[var(--cb-well)] hover:text-[var(--cb-primary)]"
                          >
                            <Pencil className="h-3 w-3 opacity-60" strokeWidth={1.75} />
                            <span>{formatDzd(l.unit_price)}</span>
                          </button>
                        ) : (
                          <span className="whitespace-nowrap text-xs font-medium cb-muted tabular-nums">
                            {formatDzd(l.unit_price)}
                          </span>
                        )}
                      </td>

                      {/* Quantity */}
                      <td className="px-2 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeQty(l.key, -1);
                            }}
                            aria-label={isRtl ? 'إنقاص الكمية' : 'Decrease qty'}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] text-[var(--cb-text)] hover:bg-[var(--cb-surface-2)]"
                          >
                            <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <CartQtyInput
                            lineKey={l.key}
                            name={l.label}
                            quantity={l.qty}
                            onSelectRow={onSelectRow}
                            onSetQty={onSetQty}
                            onOpenMultiply={onOpenMultiply}
                            onRefocusBarcode={onRefocusBarcode}
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeQty(l.key, 1);
                            }}
                            aria-label={isRtl ? 'زيادة الكمية' : 'Increase qty'}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] text-[var(--cb-text)] hover:bg-[var(--cb-surface-2)]"
                          >
                            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </td>

                      {/* Line Total */}
                      <td className="px-2 py-2.5 text-end">
                        <span className="whitespace-nowrap font-bold text-[var(--cb-text)] tabular-nums">
                          {formatDzd(l.unit_price * l.qty)}
                        </span>
                      </td>

                      {/* Remove */}
                      <td className="px-2 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemove(l.key);
                          }}
                          title={isRtl ? 'حذف السطر (Delete)' : 'Delete line'}
                          aria-label={isRtl ? `حذف ${l.label}` : `Delete ${l.label}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg cb-muted transition-colors hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)]"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--cb-line)] bg-[var(--cb-surface-2)]/60 px-3.5 py-1.5 text-xs cb-muted">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <kbd
                  dir="ltr"
                  className="rounded border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-1 py-px font-mono font-semibold text-[var(--cb-text)]"
                >
                  ↑↓
                </kbd>
                {isRtl ? 'تنقّل' : 'Nav'}
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd
                  dir="ltr"
                  className="rounded border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-1 py-px font-mono font-semibold text-[var(--cb-primary)]"
                >
                  *
                </kbd>
                {isRtl ? 'الكمية' : 'Qty'}
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd
                  dir="ltr"
                  className="rounded border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-1 py-px font-mono font-semibold text-[var(--cb-down)]"
                >
                  Del
                </kbd>
                {isRtl ? 'حذف' : 'Remove'}
              </span>
            </div>
            {selectedIdx >= 0 && (
              <span dir="ltr" className="font-semibold text-[var(--cb-text)] tabular-nums">
                {selectedIdx + 1} / {cart.length}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
});
