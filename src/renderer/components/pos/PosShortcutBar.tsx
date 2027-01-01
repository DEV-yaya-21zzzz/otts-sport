import { memo } from 'react';
import {
  FileText,
  FolderOpen,
  PauseCircle,
  Percent,
  Printer,
  ReceiptText,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import type { ParkedCart, PosDisplayPayment } from '../../utils/posStore';

interface PosShortcutBarProps {
  cartCount: number;
  submitting: boolean;
  payment: PosDisplayPayment;
  onChangePayment: (p: PosDisplayPayment) => void;
  enableCustomerCredit: boolean;
  hasCustomer: boolean;
  discountMode: 'percent' | 'amount';
  onToggleDiscountMode: () => void;
  discountInput: string;
  onChangeDiscountInput: (v: string) => void;
  parkedCarts: ParkedCart[];
  onParkCart: () => void;
  onResumeParked: (p: ParkedCart) => void;
  onDeleteParked: (id: string) => void;
  templatesCount: number;
  onOpenSaveTemplate: () => void;
  onOpenTemplates: () => void;
  onOpenCheckoutOptions: () => void;
  onSaveNoPrint: () => void;
  onSaveAndPrint: () => void;
  onOpenAddCustomer: () => void;
  onOpenQuickProduct: () => void;
  onOpenShift: () => void;
  hasOpenShift: boolean;
  onOpenZReport: () => void;
  onOpenInvoices?: () => void;
  onOpenMultiply: () => void;
  onClearCart: () => void;
}

export const PosShortcutBar = memo(function PosShortcutBar({
  cartCount,
  submitting,
  payment,
  onChangePayment,
  enableCustomerCredit,
  hasCustomer,
  discountMode,
  onToggleDiscountMode,
  discountInput,
  onChangeDiscountInput,
  parkedCarts,
  onParkCart,
  onResumeParked,
  onDeleteParked,
  templatesCount,
  onOpenSaveTemplate,
  onOpenTemplates,
  onOpenCheckoutOptions,
  onSaveNoPrint,
  onSaveAndPrint,
  onOpenAddCustomer,
  onOpenQuickProduct,
  onOpenShift,
  hasOpenShift,
  onOpenZReport,
  onOpenInvoices,
  onOpenMultiply,
  onClearCart,
}: PosShortcutBarProps) {
  const { isRtl } = useLocale();

  return (
    <div className="shrink-0 space-y-2">
      {/* Parked carts strip */}
      {parkedCarts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-2.5 py-1.5">
          <span className="text-xs font-semibold cb-muted">
            {isRtl ? 'معلّقة:' : 'Held:'}
          </span>
          {parkedCarts.map((pk) => (
            <div
              key={pk.id}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] ps-2.5 pe-1 py-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => onResumeParked(pk)}
                className="font-semibold text-[var(--cb-primary)] hover:underline"
              >
                {pk.label} ({pk.cart.reduce((s, l) => s + l.qty, 0)})
              </button>
              <button
                type="button"
                onClick={() => onDeleteParked(pk.id)}
                aria-label={isRtl ? 'حذف السلة المعلقة' : 'Delete held cart'}
                className="rounded-full p-0.5 cb-muted hover:text-[var(--cb-down)]"
              >
                <X className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Slim Utility Controls Row (fits cleanly on 1 row on desktop) */}
      <div className="cb-pane flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5">
        <div className="flex items-center gap-1.5">
          {/* Payment method */}
          <select
            value={payment}
            onChange={(e) => onChangePayment(e.target.value as PosDisplayPayment)}
            aria-label={isRtl ? 'طريقة الدفع' : 'Payment method'}
            className="cb-input h-8 w-auto min-w-[84px] px-2 text-xs font-semibold"
          >
            <option value="cash">{isRtl ? 'نقداً' : 'Cash'}</option>
            <option value="card">{isRtl ? 'بطاقة بنكية' : 'Card'}</option>
            <option value="baridimob">{isRtl ? 'بريدي موب' : 'BaridiMob'}</option>
            {enableCustomerCredit && hasCustomer && (
              <option value="credit">{isRtl ? 'آجل (كريدي)' : 'Credit'}</option>
            )}
            {enableCustomerCredit && hasCustomer && (
              <option value="mixed">{isRtl ? 'جزئي + كريدي' : 'Partial'}</option>
            )}
          </select>

          {/* Discount */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleDiscountMode}
              title={isRtl ? 'تبديل نوع التخفيض (% أو دج)' : 'Toggle discount (% / DZD)'}
              className="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface-2)] text-xs font-bold text-[var(--cb-primary)] hover:bg-[var(--cb-primary-soft)]"
            >
              {discountMode === 'percent' ? <Percent className="h-3.5 w-3.5" /> : 'دج'}
            </button>
            <input
              type="number"
              min="0"
              dir="ltr"
              value={discountInput}
              onChange={(e) => onChangeDiscountInput(e.target.value)}
              placeholder={isRtl ? 'خصم' : 'Disc'}
              aria-label={isRtl ? 'التخفيض' : 'Discount'}
              className="cb-input h-8 w-[60px] px-1.5 text-center text-xs tabular-nums"
            />
          </div>

          {/* Advanced checkout / targeted gym discounts */}
          <button
            type="button"
            disabled={cartCount === 0 || submitting}
            onClick={onOpenCheckoutOptions}
            title={isRtl ? 'خيارات البيع والتخفيضات المفصلة (منتجات / حصص / خدمات)' : 'Checkout & targeted discounts'}
            className="inline-flex h-8 items-center whitespace-nowrap rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface-2)] px-2 text-xs font-semibold text-[var(--cb-text)] transition-colors hover:bg-[var(--cb-well)] disabled:opacity-45"
          >
            {isRtl ? 'خيارات' : 'Options'}
          </button>
        </div>

        {/* Shortcut chips + utility icons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenMultiply}
            title={isRtl ? 'ضرب / تحديد الكمية (*)' : 'Multiply qty (*)'}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-1.5 text-xs font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-2)]"
          >
            <span className="hidden 2xl:inline">{isRtl ? 'الكمية' : 'Qty'}</span>
            <kbd className="rounded bg-[var(--cb-well)] px-1 font-mono text-xs font-bold text-[var(--cb-primary)]" dir="ltr">
              *
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenAddCustomer}
            title={isRtl ? 'إضافة مشترك جديد (F4)' : 'Add member (F4)'}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-1.5 text-xs font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-2)]"
          >
            <span className="hidden 2xl:inline">{isRtl ? 'مشترك' : 'Member'}</span>
            <kbd className="rounded bg-[var(--cb-well)] px-1 font-mono text-xs font-semibold cb-muted" dir="ltr">
              F4
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenQuickProduct}
            title={isRtl ? 'إضافة منتج سريع (F5)' : 'Quick product (F5)'}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-1.5 text-xs font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-2)]"
          >
            <span className="hidden 2xl:inline">{isRtl ? 'منتج' : 'Item'}</span>
            <kbd className="rounded bg-[var(--cb-well)] px-1 font-mono text-xs font-semibold cb-muted" dir="ltr">
              F5
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenShift}
            data-testid="pos-shift-btn"
            title={isRtl ? 'إدارة أو فتح الوردية (F6)' : 'Shift drawer (F6)'}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-1.5 text-xs font-semibold transition-colors ${
              hasOpenShift
                ? 'border-[var(--cb-up)]/30 bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                : 'border-[var(--cb-warn)]/30 bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]'
            }`}
          >
            <span className="hidden 2xl:inline">
              {hasOpenShift ? (isRtl ? 'وردية' : 'Shift') : isRtl ? 'فتح وردية' : 'Open'}
            </span>
            <kbd className="rounded bg-[var(--cb-surface)]/80 px-1 font-mono text-xs font-semibold" dir="ltr">
              F6
            </kbd>
          </button>

          <span className="mx-0.5 hidden h-5 w-px bg-[var(--cb-line)] sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={onParkCart}
            disabled={cartCount === 0}
            title={isRtl ? 'تعليق السلة الحالية (F8)' : 'Hold cart (F8)'}
            aria-label={isRtl ? 'تعليق السلة' : 'Hold cart'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] cb-muted hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-primary)] disabled:opacity-40"
          >
            <PauseCircle className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={onOpenSaveTemplate}
            disabled={cartCount === 0}
            title={isRtl ? 'حفظ السلة كقالب' : 'Save template'}
            aria-label={isRtl ? 'حفظ قالب' : 'Save template'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] cb-muted hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-primary)] disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={onOpenTemplates}
            title={isRtl ? `القوالب المحفوظة (${templatesCount})` : `Templates (${templatesCount})`}
            aria-label={isRtl ? 'القوالب المحفوظة' : 'Templates'}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-2 text-xs font-semibold cb-muted hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-primary)]"
          >
            <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="tabular-nums">{templatesCount}</span>
          </button>

          <button
            type="button"
            onClick={onOpenZReport}
            data-testid="pos-zreport-btn"
            title={isRtl ? 'إقفال اليومية (Z)' : 'Z-Report'}
            aria-label={isRtl ? 'تقرير Z' : 'Z-Report'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] cb-muted hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-primary)]"
          >
            <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>

          {onOpenInvoices && (
            <button
              type="button"
              onClick={onOpenInvoices}
              title={isRtl ? 'التقارير والفواتير' : 'Invoices & Reports'}
              aria-label={isRtl ? 'التقارير والفواتير' : 'Invoices'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] cb-muted hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-primary)]"
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}

          <button
            type="button"
            onClick={onClearCart}
            disabled={cartCount === 0}
            title={isRtl ? 'تفريغ السلة' : 'Clear cart'}
            aria-label={isRtl ? 'تفريغ السلة' : 'Clear cart'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface)] cb-muted hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)] disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Two Big Side-by-Side Settlement Buttons (Exact ERP-OTTS-VII signature) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          disabled={cartCount === 0 || submitting}
          onClick={onSaveAndPrint}
          data-testid="pos-save-print-btn"
          className="cb-btn cb-btn-sport min-h-12 h-12 min-w-0 justify-center gap-2 rounded-xl px-3 text-xs font-bold disabled:border-[var(--cb-line-2)] disabled:bg-[var(--cb-surface-2)] disabled:text-[var(--cb-muted)] disabled:opacity-100 sm:justify-between sm:px-4 sm:text-base"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <Printer className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" strokeWidth={1.85} />
            <span className="truncate">{isRtl ? 'حفظ وطباعة' : 'Save & Print'}</span>
          </span>
          <kbd
            dir="ltr"
            className="hidden shrink-0 rounded-md bg-white/90 px-2 py-0.5 font-mono text-xs font-bold text-[#111215] sm:inline-block"
          >
            F3
          </kbd>
        </button>

        <button
          type="button"
          disabled={cartCount === 0 || submitting}
          onClick={onSaveNoPrint}
          data-testid="pos-save-only-btn"
          className="cb-btn min-h-12 h-12 min-w-0 justify-center rounded-xl px-3 text-xs font-bold sm:justify-between sm:px-4 sm:text-base"
        >
          <span className="truncate">{isRtl ? 'حفظ بدون طباعة' : 'Save Only'}</span>
          <kbd
            dir="ltr"
            className="hidden shrink-0 rounded-md border border-[var(--cb-line-2)] bg-[var(--cb-surface-2)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--cb-text)] sm:inline-block"
          >
            F2
          </kbd>
        </button>
      </div>
    </div>
  );
});
