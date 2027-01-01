import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Banknote,
  CalendarDays,
  Check,
  CreditCard,
  Loader2,
  Printer,
  Search,
  Smartphone,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type { AppSettings, DayCloseSummary, Invoice, Member } from '../../../shared/types';
import { useLocale } from '../../context/LocaleContext';
import { formatDzd } from '../../utils/format';
import {
  computeShiftDrawer,
  type PosDisplayPayment,
  type PosShift,
} from '../../utils/posStore';
import type { PosPricingResult } from '../../utils/posPricing';

// ── 1. F1 Customer / Member Picker Modal (ERP-OTTS-VII PosCustomerModal) ──
export function PosCustomerModal({
  members,
  selectedMember,
  onPick,
  onClear,
  onOpenAddMember,
  onClose,
}: {
  members: Member[];
  selectedMember: Member | null;
  onPick: (m: Member) => void;
  onClear: () => void;
  onOpenAddMember: () => void;
  onClose: () => void;
}) {
  const { isRtl } = useLocale();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      `${m.full_name} ${m.code} ${m.phone || ''}`.toLowerCase().includes(q)
    );
  }, [members, query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown' && filtered.length > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % filtered.length);
      return;
    }
    if (e.key === 'ArrowUp' && filtered.length > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
      return;
    }
    if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      onPick(filtered[activeIdx]);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isRtl ? 'لوحة المشترك' : 'Member Picker'}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="cb-float flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--cb-line)] px-4 py-3">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-[var(--cb-primary)]" strokeWidth={1.75} />
            <h3 className="text-base font-bold text-[var(--cb-text)]">
              {isRtl ? 'لوحة المشترك' : 'Select Member'}
            </h3>
            <kbd
              dir="ltr"
              className="rounded border border-[var(--cb-line-2)] bg-[var(--cb-surface-2)] px-1.5 py-0.5 font-mono text-xs font-semibold cb-muted"
            >
              F1
            </kbd>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAddMember();
              }}
              className="cb-btn cb-btn-sport cb-btn-sm"
            >
              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              {isRtl ? 'مشترك جديد' : 'New Member'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 cb-muted hover:bg-[var(--cb-well)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="border-b border-[var(--cb-line)] p-3.5">
          <div className="relative">
            <Search
              className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 cb-muted ${
                isRtl ? 'right-3' : 'left-3'
              }`}
              strokeWidth={1.75}
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
              placeholder={
                isRtl
                  ? 'ابحث بالاسم، رمز البطاقة (OTTS-...) أو رقم الهاتف…'
                  : 'Search name, card code, or phone…'
              }
              className={`cb-input text-sm ${isRtl ? 'pr-9 pl-3' : 'pl-9 pr-3'}`}
            />
          </div>
        </div>

        <div className="cb-scroll min-h-0 flex-1 overflow-y-auto p-2.5">
          <button
            type="button"
            onClick={() => {
              onClear();
              onClose();
            }}
            className={`mb-2 flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-start transition-colors ${
              !selectedMember
                ? 'border-[var(--cb-primary)]/40 bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]'
                : 'border-[var(--cb-line)] hover:bg-[var(--cb-surface-2)]'
            }`}
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--cb-line-2)] bg-[var(--cb-surface)] text-[var(--cb-primary)]">
                <User className="h-4 w-4" strokeWidth={1.75} />
              </span>
              {isRtl ? 'زبون عابر (بدون ربط بطاقة)' : 'Walk-in Customer'}
            </span>
            {!selectedMember && <Check className="h-4 w-4 text-[var(--cb-primary)]" strokeWidth={2} />}
          </button>

          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm cb-muted">
              {isRtl ? 'لا يوجد مشترك مطابق للبحث.' : 'No matching members.'}
            </div>
          ) : (
            <ul className="space-y-1">
              {filtered.map((m, idx) => {
                const isSelected = selectedMember?.id === m.id;
                const isActive = idx === activeIdx;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(m);
                        onClose();
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-start transition-colors ${
                        isSelected
                          ? 'border-[var(--cb-primary)]/45 bg-[var(--cb-primary-soft)]'
                          : isActive
                            ? 'border-[var(--cb-primary)]/25 bg-[var(--cb-surface-2)]'
                            : 'border-transparent hover:bg-[var(--cb-surface-2)]/70'
                      }`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--cb-well)] text-sm font-bold text-[var(--cb-primary)]">
                        {m.full_name.trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[var(--cb-text)]">
                            {m.full_name}
                          </span>
                          <span className="shrink-0 rounded-md border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--cb-primary)]">
                            {m.active_sub
                              ? m.active_sub.sessions_remaining === null
                                ? isRtl
                                  ? 'مفتوح'
                                  : 'VIP'
                                : `${m.active_sub.sessions_remaining} ${isRtl ? 'حصة' : 'left'}`
                              : isRtl
                                ? 'منتهي'
                                : 'Expired'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs cb-muted">
                          <span className="font-mono" dir="ltr">
                            {m.code}
                          </span>
                          {m.phone && (
                            <span className="tabular-nums" dir="ltr">
                              {m.phone}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-end">
                        {m.credit_balance > 0 ? (
                          <span className="whitespace-nowrap text-xs font-bold text-[var(--cb-down)] tabular-nums">
                            {isRtl ? 'دين' : 'Due'} {formatDzd(m.credit_balance)}
                          </span>
                        ) : (
                          <span className="whitespace-nowrap text-xs font-semibold text-[var(--cb-up)] tabular-nums">
                            {m.loyalty_points} {isRtl ? 'نقطة' : 'pts'}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--cb-line)] px-4 py-2.5 text-xs cb-muted">
          <span>
            {isRtl ? '↑/↓ للتنقل · Enter للاختيار · Esc للإغلاق' : '↑/↓ navigate · Enter pick · Esc close'}
          </span>
          <button type="button" onClick={onClose} className="cb-btn cb-btn-sm">
            {isRtl ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 2. F4 Quick Add Member Modal ──
export function QuickMemberModal({
  onCreated,
  onClose,
}: {
  onCreated: (m: Member) => void;
  onClose: () => void;
}) {
  const { isRtl } = useLocale();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const m = await window.api.members.create({
        full_name: fullName.trim(),
        phone: phone.trim() || undefined,
      });
      onCreated(m);
    } catch (error) {
      setErr((error as Error).message);
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="cb-float w-full max-w-sm overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3">
          <h3 className="text-sm font-bold text-[var(--cb-text)]">
            {isRtl ? 'إضافة مشترك جديد سريع (F4)' : 'Quick Add Member (F4)'}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 cb-muted hover:bg-[var(--cb-well)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 p-4">
          {err && (
            <div className="rounded-lg bg-[var(--cb-down-soft)] px-3 py-2 text-xs font-semibold text-[var(--cb-down)]">
              {err}
            </div>
          )}
          <label className="block">
            <span className="cb-muted mb-1 block text-xs font-semibold">
              {isRtl ? 'الاسم الكامل *' : 'Full Name *'}
            </span>
            <input
              autoFocus
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={isRtl ? 'مثال: أمين بن علي' : 'Member full name'}
              className="cb-input"
            />
          </label>
          <label className="block">
            <span className="cb-muted mb-1 block text-xs font-semibold">
              {isRtl ? 'رقم الهاتف (اختياري)' : 'Phone (optional)'}
            </span>
            <input
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0550 00 00 00"
              className="cb-input tabular-nums"
            />
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--cb-line)] px-4 py-3">
          <button type="button" onClick={onClose} className="cb-btn cb-btn-sm">
            {isRtl ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" disabled={busy || !fullName.trim()} className="cb-btn cb-btn-sport cb-btn-sm">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            {isRtl ? 'حفظ وربط' : 'Save & Link'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ── 3. F5 Quick Add Product Modal ──
export function QuickProductModal({
  initialBarcode,
  onCreated,
  onClose,
}: {
  initialBarcode: string;
  onCreated: (p: { id: number; name: string; category: string | null; barcode: string | null; sale_price: number; stock_qty: number }) => void;
  onClose: () => void;
}) {
  const { isRtl } = useLocale();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('مشروبات');
  const [barcode, setBarcode] = useState(initialBarcode);
  const [salePrice, setSalePrice] = useState('150');
  const [costPrice, setCostPrice] = useState('90');
  const [initialStock, setInitialStock] = useState('10');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const created = await window.api.products.create({
        name: name.trim(),
        category: category.trim() || null,
        barcode: barcode.trim() || null,
        sale_price: Math.max(0, Math.round(Number(salePrice) || 0)),
        cost_price: Math.max(0, Math.round(Number(costPrice) || 0)),
        min_stock: 5,
        initial_stock: Math.max(0, Math.round(Number(initialStock) || 0)),
      });
      onCreated(created);
    } catch (error) {
      setErr((error as Error).message);
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="cb-float w-full max-w-md overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3">
          <h3 className="text-sm font-bold text-[var(--cb-text)]">
            {isRtl ? 'إضافة منتج سريع للصالة (F5)' : 'Quick Add Product (F5)'}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 cb-muted hover:bg-[var(--cb-well)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 p-4">
          {err && (
            <div className="rounded-lg bg-[var(--cb-down-soft)] px-3 py-2 text-xs font-semibold text-[var(--cb-down)]">
              {err}
            </div>
          )}
          <label className="block">
            <span className="cb-muted mb-1 block text-xs font-semibold">
              {isRtl ? 'اسم المنتج *' : 'Product Name *'}
            </span>
            <input
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isRtl ? 'مثال: كرياتين مونوهيدرات' : 'Creatine Monohydrate'}
              className="cb-input"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="cb-muted mb-1 block text-xs font-semibold">
                {isRtl ? 'الفئة' : 'Category'}
              </span>
              <input value={category} onChange={(e) => setCategory(e.target.value)} className="cb-input" />
            </label>
            <label className="block">
              <span className="cb-muted mb-1 block text-xs font-semibold">
                {isRtl ? 'الباركود' : 'Barcode'}
              </span>
              <input dir="ltr" value={barcode} onChange={(e) => setBarcode(e.target.value)} className="cb-input font-mono" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="cb-muted mb-1 block text-xs font-semibold">
                {isRtl ? 'سعر البيع' : 'Sale DZD'}
              </span>
              <input type="number" min="0" dir="ltr" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} className="cb-input tabular-nums" />
            </label>
            <label className="block">
              <span className="cb-muted mb-1 block text-xs font-semibold">
                {isRtl ? 'التكلفة' : 'Cost DZD'}
              </span>
              <input type="number" min="0" dir="ltr" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} className="cb-input tabular-nums" />
            </label>
            <label className="block">
              <span className="cb-muted mb-1 block text-xs font-semibold">
                {isRtl ? 'الكمية' : 'Initial Qty'}
              </span>
              <input type="number" min="0" dir="ltr" value={initialStock} onChange={(e) => setInitialStock(e.target.value)} className="cb-input tabular-nums" />
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--cb-line)] px-4 py-3">
          <button type="button" onClick={onClose} className="cb-btn cb-btn-sm">
            {isRtl ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" disabled={busy || !name.trim()} className="cb-btn cb-btn-sport cb-btn-sm">
            {isRtl ? 'إضافة للسلة' : 'Save & Add'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ── 4. Checkout Confirmation Modal (matching ERP-OTTS-VII 06_pos_checkout.png) ──
export function PosCheckoutModal({
  pricing,
  payment,
  onChangePayment,
  member,
  settings,
  discountProducts,
  discountSessions,
  discountServices,
  redeemPoints,
  paidAmount,
  onChangeDiscountProducts,
  onChangeDiscountSessions,
  onChangeDiscountServices,
  onChangeRedeemPoints,
  onChangePaidAmount,
  submitting,
  onConfirm,
  onClose,
}: {
  pricing: PosPricingResult;
  payment: PosDisplayPayment;
  onChangePayment: (p: PosDisplayPayment) => void;
  member: Member | null;
  settings: AppSettings;
  discountProducts: number;
  discountSessions: number;
  discountServices: number;
  redeemPoints: number;
  paidAmount: number;
  onChangeDiscountProducts: (v: number) => void;
  onChangeDiscountSessions: (v: number) => void;
  onChangeDiscountServices: (v: number) => void;
  onChangeRedeemPoints: (v: number) => void;
  onChangePaidAmount: (v: number) => void;
  submitting: boolean;
  onConfirm: (shouldPrint: boolean) => void;
  onClose: () => void;
}) {
  const { isRtl } = useLocale();
  const [received, setReceived] = useState(String(pricing.total));

  const methods: Array<{
    id: PosDisplayPayment;
    label: string;
    icon: typeof Banknote;
    disabled?: boolean;
  }> = [
    { id: 'cash', label: isRtl ? 'نقداً' : 'Cash', icon: Banknote },
    { id: 'card', label: isRtl ? 'بطاقة' : 'Card', icon: CreditCard },
    { id: 'baridimob', label: isRtl ? 'بريدي موب' : 'BaridiMob', icon: Smartphone },
    {
      id: 'credit',
      label: isRtl ? 'آجل (كريدي)' : 'Credit',
      icon: Wallet,
      disabled: !(settings.credit_enabled && member),
    },
  ];

  const receivedNum = Math.max(0, Number(received) || 0);
  const change = payment === 'cash' ? Math.max(0, receivedNum - pricing.total) : 0;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="pos-checkout-modal"
        onClick={(e) => e.stopPropagation()}
        className="cb-float flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-5 py-3.5">
          <div>
            <h3 className="text-base font-bold text-[var(--cb-text)]">
              {isRtl ? 'تأكيد عملية البيع وخيارات الدفع' : 'Checkout Confirmation'}
            </h3>
            <p className="text-xs cb-muted">
              {member
                ? `${member.full_name} · ${member.code}`
                : isRtl
                  ? 'زبون عابر — بيع مباشر'
                  : 'Walk-in direct sale'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 cb-muted hover:bg-[var(--cb-well)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="cb-scroll space-y-4 overflow-y-auto p-5">
          {/* Payment Method Icon Tiles (matching ERP-OTTS-VII 06_pos_checkout.png) */}
          <div>
            <span className="cb-muted mb-2 block text-xs font-bold">
              {isRtl ? 'طريقة الدفع' : 'Payment Method'}
            </span>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {methods.map((m) => {
                const Icon = m.icon;
                const active = payment === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={m.disabled}
                    onClick={() => onChangePayment(m.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      active
                        ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]'
                        : 'border-[var(--cb-line)] bg-[var(--cb-surface)] text-[var(--cb-text)] hover:bg-[var(--cb-surface-2)]'
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
            {settings.credit_enabled && member && (
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangePayment('mixed')}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    payment === 'mixed'
                      ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]'
                      : 'border-[var(--cb-line)] cb-muted'
                  }`}
                >
                  {isRtl ? 'دفع جزئي + كريدي' : 'Partial + Credit'}
                </button>
                {payment === 'mixed' && (
                  <input
                    type="number"
                    min={0}
                    max={pricing.total}
                    dir="ltr"
                    value={paidAmount}
                    onChange={(e) =>
                      onChangePaidAmount(Math.max(0, Math.min(pricing.total, Number(e.target.value) || 0)))
                    }
                    className="cb-input h-8 w-36 text-xs tabular-nums"
                    placeholder={isRtl ? 'المدفوع الآن' : 'Paid now'}
                  />
                )}
              </div>
            )}
          </div>

          {/* Targeted Optional Discounts (Products / Sessions / Services) */}
          <div className="space-y-2.5 rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-3.5">
            <div className="text-xs font-bold text-[var(--cb-text)]">
              {isRtl
                ? 'تخفيضات اختيارية مفصّلة (دج)'
                : 'Targeted Optional Discounts (DZD)'}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <label className="block">
                <span className="cb-muted mb-1 block text-xs">
                  {isRtl ? `المنتجات (${formatDzd(pricing.productsSubtotal)})` : 'Products'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={pricing.productsSubtotal}
                  disabled={pricing.productsSubtotal === 0}
                  dir="ltr"
                  value={discountProducts}
                  onChange={(e) => onChangeDiscountProducts(Math.max(0, Number(e.target.value) || 0))}
                  className="cb-input h-9 text-xs tabular-nums"
                />
              </label>
              <label className="block">
                <span className="cb-muted mb-1 block text-xs">
                  {isRtl ? `الحصص (${formatDzd(pricing.sessionsSubtotal)})` : 'Sessions'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={pricing.sessionsSubtotal}
                  disabled={pricing.sessionsSubtotal === 0}
                  dir="ltr"
                  value={discountSessions}
                  onChange={(e) => onChangeDiscountSessions(Math.max(0, Number(e.target.value) || 0))}
                  className="cb-input h-9 text-xs tabular-nums"
                />
              </label>
              <label className="block">
                <span className="cb-muted mb-1 block text-xs">
                  {isRtl ? `الخدمات (${formatDzd(pricing.servicesSubtotal)})` : 'Services'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={pricing.servicesSubtotal}
                  disabled={pricing.servicesSubtotal === 0}
                  dir="ltr"
                  value={discountServices}
                  onChange={(e) => onChangeDiscountServices(Math.max(0, Number(e.target.value) || 0))}
                  className="cb-input h-9 text-xs tabular-nums"
                />
              </label>
            </div>
            {settings.loyalty_enabled && member && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs cb-muted tabular-nums">
                  {isRtl
                    ? `استبدال نقاط الولاء (المتاح: ${member.loyalty_points} نقطة)`
                    : `Redeem Loyalty Points (${member.loyalty_points})`}
                </span>
                <input
                  type="number"
                  min={0}
                  max={member.loyalty_points}
                  dir="ltr"
                  value={redeemPoints}
                  onChange={(e) =>
                    onChangeRedeemPoints(
                      Math.max(0, Math.min(member.loyalty_points, Number(e.target.value) || 0))
                    )
                  }
                  className="cb-input h-8 w-24 text-xs tabular-nums"
                />
              </div>
            )}
          </div>

          {/* Cash Received & Change */}
          {payment === 'cash' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="cb-muted mb-1 block text-xs font-semibold">
                  {isRtl ? 'المبلغ المستلم (دج)' : 'Amount Received (DZD)'}
                </span>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
                  className="cb-input font-bold tabular-nums"
                />
              </label>
              <div className="rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-3 py-2">
                <span className="cb-muted block text-xs font-semibold">
                  {isRtl ? 'الباقي للزبون' : 'Change Due'}
                </span>
                <span className="mt-0.5 block text-base font-bold text-[var(--cb-up)] tabular-nums">
                  {formatDzd(change)}
                </span>
              </div>
            </div>
          )}

          {/* Summary Box */}
          <div className="space-y-1.5 rounded-xl border border-[var(--cb-line)] p-3.5 text-xs">
            <div className="flex justify-between">
              <span className="cb-muted">{isRtl ? 'المجموع الفرعي' : 'Subtotal'}</span>
              <span className="font-semibold tabular-nums">{formatDzd(pricing.subtotal)}</span>
            </div>
            {pricing.manualDiscountTotal > 0 && (
              <div className="flex justify-between text-[var(--cb-up)]">
                <span>{isRtl ? 'التخفيضات' : 'Discounts'}</span>
                <span className="font-semibold tabular-nums">−{formatDzd(pricing.manualDiscountTotal)}</span>
              </div>
            )}
            {pricing.pointsDiscount > 0 && (
              <div className="flex justify-between text-[var(--cb-up)]">
                <span>{isRtl ? `نقاط الولاء (${pricing.pointsRedeemed})` : 'Points'}</span>
                <span className="font-semibold tabular-nums">−{formatDzd(pricing.pointsDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[var(--cb-line)] pt-2 text-base font-bold">
              <span>{isRtl ? 'الصافي للدفع' : 'Grand Total'}</span>
              <span className="text-[var(--cb-primary)] tabular-nums">{formatDzd(pricing.total)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--cb-line)] px-5 py-3.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => onConfirm(false)}
            className="cb-btn h-11 font-bold"
          >
            {isRtl ? 'تأكيد وحفظ فقط' : 'Save Only'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onConfirm(true)}
            className="cb-btn cb-btn-sport h-11 font-bold"
          >
            <Printer className="h-4 w-4" />
            {isRtl ? 'تأكيد وطباعة الوصل' : 'Confirm & Print'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 5. F6 Shift / Cash Drawer Modal (matching ERP-OTTS-VII 07_pos_shift.png) ──
export function ShiftDrawerModal({
  shift,
  todaySummary,
  userName,
  onOpenShift,
  onAddMovement,
  onCloseShift,
  onClose,
}: {
  shift: PosShift | null;
  todaySummary: DayCloseSummary | null;
  userName: string;
  onOpenShift: (openingFloat: number) => void;
  onAddMovement: (type: 'in' | 'out', amount: number, note: string) => void;
  onCloseShift: (countedCash: number, expectedCash: number) => void;
  onClose: () => void;
}) {
  const { isRtl } = useLocale();
  const [tab, setTab] = useState<'summary' | 'move' | 'close'>('summary');
  const [openingInput, setOpeningInput] = useState('0');
  const [moveType, setMoveType] = useState<'in' | 'out'>('in');
  const [moveAmount, setMoveAmount] = useState('');
  const [moveNote, setMoveNote] = useState('');
  const [countedInput, setCountedInput] = useState('');

  const cashSales = todaySummary?.cash_total ?? 0;
  const { cashIn, cashOut, expectedCash } = computeShiftDrawer({
    openingFloat: shift?.openingFloat ?? 0,
    cashSales,
    movements: shift?.movements ?? [],
  });

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="pos-shift-modal"
        onClick={(e) => e.stopPropagation()}
        className="cb-float flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-5 py-3.5">
          <div>
            <h3 className="text-base font-bold text-[var(--cb-text)]">
              {shift
                ? isRtl
                  ? 'إدارة وردية الصندوق المفتوحة'
                  : 'Open Shift Cash Drawer'
                : isRtl
                  ? 'فتح وردية صندوق جديدة'
                  : 'Open New Shift'}
            </h3>
            {shift && (
              <p className="text-xs cb-muted tabular-nums">
                {shift.openedBy} · {shift.openedAt}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 cb-muted hover:bg-[var(--cb-well)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!shift ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onOpenShift(Math.max(0, Math.round(Number(openingInput) || 0)));
            }}
            className="space-y-4 p-5"
          >
            <p className="text-sm cb-muted">
              {isRtl
                ? `مرحباً ${userName}. أدخل الرصيد الافتتاحي الموجود في درج الصندوق لبدء الوردية.`
                : `Enter the opening cash float in the drawer to start your shift.`}
            </p>
            <label className="block">
              <span className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'الرصيد الافتتاحي (دج)' : 'Opening Float (DZD)'}
              </span>
              <input
                type="number"
                min="0"
                dir="ltr"
                autoFocus
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                className="cb-input h-12 text-lg font-bold tabular-nums"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="cb-btn">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport">
                {isRtl ? 'فتح الوردية الآن' : 'Open Shift'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* 3 Tabs matching ERP-OTTS-VII 07_pos_shift.png */}
            <div className="grid grid-cols-3 gap-1 border-b border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-1.5">
              {(
                [
                  ['summary', isRtl ? 'الملخص' : 'Summary'],
                  ['move', isRtl ? 'سحب / إيداع' : 'In / Out'],
                  ['close', isRtl ? 'إقفال الوردية' : 'Close Shift'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    tab === id
                      ? 'bg-[var(--cb-surface)] text-[var(--cb-primary)] shadow-sm'
                      : 'cb-muted hover:text-[var(--cb-text)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="cb-scroll min-h-0 flex-1 overflow-y-auto p-5">
              {tab === 'summary' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-[var(--cb-line)] p-3">
                      <span className="cb-muted block">{isRtl ? 'الرصيد الافتتاحي' : 'Opening Float'}</span>
                      <strong className="mt-1 block text-base font-bold tabular-nums">
                        {formatDzd(shift.openingFloat)}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-[var(--cb-line)] p-3">
                      <span className="cb-muted block">{isRtl ? 'المبيعات النقدية اليوم' : 'Cash Sales'}</span>
                      <strong className="mt-1 block text-base font-bold text-[var(--cb-up)] tabular-nums">
                        {formatDzd(cashSales)}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-[var(--cb-line)] p-3">
                      <span className="cb-muted block">{isRtl ? 'الإيداعات النقدية' : 'Cash Deposits'}</span>
                      <strong className="mt-1 block text-base font-bold text-[var(--cb-up)] tabular-nums">
                        +{formatDzd(cashIn)}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-[var(--cb-line)] p-3">
                      <span className="cb-muted block">{isRtl ? 'السحوبات النقدية' : 'Withdrawals'}</span>
                      <strong className="mt-1 block text-base font-bold text-[var(--cb-down)] tabular-nums">
                        −{formatDzd(cashOut)}
                      </strong>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--cb-primary)]/35 bg-[var(--cb-primary-soft)] px-4 py-3 text-center">
                    <span className="block text-xs font-semibold text-[var(--cb-primary-ink)]">
                      {isRtl ? 'الرصيد المتوقع في الدرج الآن' : 'Expected in Drawer Now'}
                    </span>
                    <strong className="mt-1 block text-2xl font-bold text-[var(--cb-primary)] tabular-nums">
                      {formatDzd(expectedCash)}
                    </strong>
                  </div>

                  {shift.movements.length > 0 && (
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-bold cb-muted">
                        {isRtl ? 'آخر حركات الصندوق' : 'Recent Drawer Movements'}
                      </h4>
                      <div className="divide-y divide-[var(--cb-line)] rounded-xl border border-[var(--cb-line)]">
                        {shift.movements.map((mv) => (
                          <div key={mv.id} className="flex items-center justify-between px-3 py-2 text-xs">
                            <div>
                              <span className="font-semibold text-[var(--cb-text)]">
                                {mv.note || (mv.type === 'in' ? (isRtl ? 'إيداع نقدي' : 'Deposit') : isRtl ? 'سحب نقدي' : 'Withdrawal')}
                              </span>
                              <span className="ms-2 cb-faint tabular-nums">{mv.at}</span>
                            </div>
                            <span
                              className={`font-bold tabular-nums ${
                                mv.type === 'in' ? 'text-[var(--cb-up)]' : 'text-[var(--cb-down)]'
                              }`}
                            >
                              {mv.type === 'in' ? '+' : '−'}
                              {formatDzd(mv.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'move' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const amt = Math.round(Number(moveAmount) || 0);
                    if (amt <= 0) return;
                    onAddMovement(moveType, amt, moveNote.trim());
                    setMoveAmount('');
                    setMoveNote('');
                    setTab('summary');
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMoveType('in')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                        moveType === 'in'
                          ? 'border-[var(--cb-up)] bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                          : 'border-[var(--cb-line)] cb-muted'
                      }`}
                    >
                      <ArrowDownCircle className="h-4 w-4" />
                      {isRtl ? 'إيداع نقدي (+)' : 'Deposit (+)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMoveType('out')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                        moveType === 'out'
                          ? 'border-[var(--cb-down)] bg-[var(--cb-down-soft)] text-[var(--cb-down)]'
                          : 'border-[var(--cb-line)] cb-muted'
                      }`}
                    >
                      <ArrowUpCircle className="h-4 w-4" />
                      {isRtl ? 'سحب / مصروف (−)' : 'Withdraw (−)'}
                    </button>
                  </div>
                  <label className="block">
                    <span className="cb-muted mb-1 block text-xs font-semibold">
                      {isRtl ? 'المبلغ (دج)' : 'Amount (DZD)'}
                    </span>
                    <input
                      type="number"
                      min="1"
                      dir="ltr"
                      required
                      value={moveAmount}
                      onChange={(e) => setMoveAmount(e.target.value)}
                      className="cb-input font-bold tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="cb-muted mb-1 block text-xs font-semibold">
                      {isRtl ? 'البيان / السبب' : 'Reason / Note'}
                    </span>
                    <input
                      value={moveNote}
                      onChange={(e) => setMoveNote(e.target.value)}
                      placeholder={isRtl ? 'مثال: شراء ماء للمشتركين' : 'e.g. Petty cash'}
                      className="cb-input"
                    />
                  </label>
                  <button type="submit" className="cb-btn cb-btn-sport w-full">
                    {isRtl ? 'تسجيل الحركة في الصندوق' : 'Record Movement'}
                  </button>
                </form>
              )}

              {tab === 'close' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onCloseShift(Math.max(0, Math.round(Number(countedInput) || 0)), expectedCash);
                  }}
                  className="space-y-3"
                >
                  <div className="rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="cb-muted">{isRtl ? 'الرصيد المتوقع' : 'Expected'}</span>
                      <strong className="tabular-nums">{formatDzd(expectedCash)}</strong>
                    </div>
                  </div>
                  <label className="block">
                    <span className="cb-muted mb-1 block text-xs font-semibold">
                      {isRtl ? 'المبلغ الفعلي المعدود في الدرج (دج)' : 'Counted Cash in Drawer (DZD)'}
                    </span>
                    <input
                      type="number"
                      min="0"
                      dir="ltr"
                      required
                      value={countedInput}
                      onChange={(e) => setCountedInput(e.target.value)}
                      placeholder={String(expectedCash)}
                      className="cb-input h-11 text-base font-bold tabular-nums"
                    />
                  </label>
                  {countedInput !== '' && (
                    <div className="flex justify-between rounded-xl border border-[var(--cb-line)] px-3 py-2 text-xs font-bold">
                      <span>{isRtl ? 'الفارق' : 'Difference'}</span>
                      <span
                        className={`tabular-nums ${
                          Number(countedInput) - expectedCash < 0
                            ? 'text-[var(--cb-down)]'
                            : 'text-[var(--cb-up)]'
                        }`}
                      >
                        {formatDzd(Math.round(Number(countedInput) || 0) - expectedCash)}
                      </span>
                    </div>
                  )}
                  <button type="submit" className="cb-btn cb-btn-sport w-full">
                    {isRtl ? 'إقفال الوردية وحفظ التقرير' : 'Close Shift'}
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── 6. Z-Report Modal (ported from ERP-OTTS-VII ZReportModal.jsx, gym-adapted) ──
export function ZReportModal({
  date,
  onChangeDate,
  summary,
  invoices,
  shift,
  gymName,
  onClose,
}: {
  date: string;
  onChangeDate: (d: string) => void;
  summary: DayCloseSummary | null;
  invoices: Invoice[];
  shift: PosShift | null;
  gymName: string;
  onClose: () => void;
}) {
  const { isRtl } = useLocale();
  const [paperWidth, setPaperWidth] = useState<'85' | '58'>('85');

  const cashSales = summary?.cash_total ?? 0;
  const { cashIn, cashOut, expectedCash } = computeShiftDrawer({
    openingFloat: shift?.openingFloat ?? 0,
    cashSales,
    movements: shift?.movements ?? [],
  });

  const handlePrint = () => {
    const w = paperWidth === '58' ? 58 : 85;
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><style>
      body{font-family:Arial,sans-serif;width:${w}mm;margin:0;padding:4mm;font-size:11px;color:#000}
      h2{margin:0 0 4px;font-size:14px;text-align:center}
      .meta{text-align:center;color:#444;font-size:10px;margin-bottom:8px}
      .row{display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px dashed #ccc}
      .tot{font-weight:bold;font-size:13px;border-top:2px solid #000;margin-top:6px;padding-top:6px}
    </style></head><body>
      <h2>${gymName}</h2>
      <div class="meta">تقرير إقفال اليومية (Z) — ${date}</div>
      <div class="row"><span>عدد الفواتير</span><span>${summary?.invoice_count ?? 0}</span></div>
      <div class="row"><span>الفواتير الملغاة</span><span>${summary?.void_count ?? 0}</span></div>
      <div class="row"><span>مبيعات نقطة البيع</span><span>${formatDzd(summary?.pos_revenue ?? 0)}</span></div>
      <div class="row"><span>إيرادات الاشتراكات</span><span>${formatDzd(summary?.subscriptions_revenue ?? 0)}</span></div>
      <div class="row"><span>التخفيضات</span><span>-${formatDzd(summary?.discounts_total ?? 0)}</span></div>
      <div class="row"><span>المبيعات النقدية</span><span>${formatDzd(cashSales)}</span></div>
      <div class="row"><span>الآجل (كريدي)</span><span>${formatDzd(summary?.credit_total ?? 0)}</span></div>
      ${shift ? `<div class="row"><span>الرصيد الافتتاحي</span><span>${formatDzd(shift.openingFloat)}</span></div>
      <div class="row"><span>إيداع / سحب</span><span>+${formatDzd(cashIn)} / -${formatDzd(cashOut)}</span></div>` : ''}
      <div class="row tot"><span>المتوقع في الصندوق</span><span>${formatDzd(expectedCash)}</span></div>
    </body></html>`;
    window.api.print.printHtml(html, w);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="pos-zreport-modal"
        onClick={(e) => e.stopPropagation()}
        className="cb-float flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--cb-line)] px-5 py-3.5">
          <h3 className="text-base font-bold text-[var(--cb-text)]">
            {isRtl ? 'تقرير إقفال اليومية (Z)' : 'Z-Report (Day Close)'}
          </h3>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <div className="relative">
              <CalendarDays
                className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 cb-muted ${
                  isRtl ? 'right-2.5' : 'left-2.5'
                }`}
              />
              <input
                type="date"
                value={date}
                onChange={(e) => onChangeDate(e.target.value)}
                className={`cb-input h-9 w-auto text-xs tabular-nums ${isRtl ? 'pr-8 pl-2' : 'pl-8 pr-2'}`}
              />
            </div>
            <select
              value={paperWidth}
              onChange={(e) => setPaperWidth(e.target.value as '85' | '58')}
              className="cb-input h-9 w-auto text-xs"
            >
              <option value="85">85mm</option>
              <option value="58">58mm</option>
            </select>
            <button type="button" onClick={handlePrint} className="cb-btn cb-btn-sport cb-btn-sm">
              <Printer className="h-4 w-4" />
              {isRtl ? 'طباعة' : 'Print'}
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 cb-muted hover:bg-[var(--cb-well)]">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="cb-scroll min-h-0 flex-1 overflow-y-auto bg-white p-6 text-zinc-900">
          <div className="flex items-start justify-between border-b-2 border-zinc-900 pb-4">
            <div>
              <p className="text-xl font-bold">{gymName}</p>
              <p className="text-xs text-zinc-500">
                {isRtl ? 'ملخص الإيرادات وحركة الصندوق اليومية' : 'Daily Revenue & Cash Drawer Summary'}
              </p>
            </div>
            <div className="text-end">
              <p className="text-base font-bold">{isRtl ? 'تقرير إقفال (Z)' : 'Z-Report'}</p>
              <p className="font-mono text-xs text-zinc-600" dir="ltr">
                {date}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-300 p-4">
              <p className="text-xs font-bold text-zinc-500">
                {isRtl ? 'ملخص المبيعات والصافي' : 'Sales Breakdown'}
              </p>
              <div className="mt-2.5 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span>{isRtl ? 'إجمالي الفواتير المدفوعة' : 'Paid Invoices'}</span>
                  <span className="font-semibold tabular-nums">{summary?.invoice_count ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span>{isRtl ? 'مبيعات نقطة البيع والمنتجات' : 'POS Sales'}</span>
                  <span className="font-semibold tabular-nums">{formatDzd(summary?.pos_revenue ?? 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{isRtl ? 'إيرادات الاشتراكات' : 'Subscriptions'}</span>
                  <span className="font-semibold tabular-nums">{formatDzd(summary?.subscriptions_revenue ?? 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{isRtl ? 'التخفيضات' : 'Discounts'}</span>
                  <span className="font-semibold text-emerald-700 tabular-nums">
                    −{formatDzd(summary?.discounts_total ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-200 pt-2 font-bold">
                  <span>{isRtl ? 'الإجمالي الكلي' : 'Gross Total'}</span>
                  <span className="tabular-nums">{formatDzd(summary?.gross_total ?? 0)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-300 p-4">
              <p className="text-xs font-bold text-zinc-500">
                {isRtl ? 'صندوق النقد والوردية' : 'Cash Drawer'}
              </p>
              <div className="mt-2.5 space-y-1.5 text-sm">
                {shift && (
                  <>
                    <div className="flex justify-between">
                      <span>{isRtl ? 'الرصيد الافتتاحي' : 'Opening Float'}</span>
                      <span className="tabular-nums">{formatDzd(shift.openingFloat)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>{isRtl ? 'إيداع / سحب الصندوق' : 'In / Out'}</span>
                      <span className="tabular-nums">
                        +{formatDzd(cashIn)} / −{formatDzd(cashOut)}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <span>{isRtl ? 'مبيعات نقدية' : 'Cash Collected'}</span>
                  <span className="tabular-nums">{formatDzd(cashSales)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{isRtl ? 'مبيعات آجلة (كريدي)' : 'Credit Sales'}</span>
                  <span className="tabular-nums">{formatDzd(summary?.credit_total ?? 0)}</span>
                </div>
                <div className="flex justify-between border-t border-zinc-200 pt-2 font-bold">
                  <span>{isRtl ? 'الرصيد المتوقع في الدرج' : 'Expected Cash'}</span>
                  <span className="tabular-nums">{formatDzd(expectedCash)}</span>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 border-t border-zinc-200 pt-3 text-xs text-zinc-500 tabular-nums">
            {isRtl
              ? `إجمالي العمليات المسجلة في هذا اليوم: ${invoices.length} فاتورة`
              : `Total records for ${date}: ${invoices.length}`}
          </p>
        </div>
      </div>
    </div>
  );
}

// ── 7. Multiply Quantity Modal (*) ──
export function MultiplyQtyModal({
  itemName,
  initialQty,
  isPending,
  onConfirm,
  onClose,
}: {
  itemName: string;
  initialQty: number | '';
  isPending: boolean;
  onConfirm: (qty: number) => void;
  onClose: () => void;
}) {
  const { isRtl } = useLocale();
  const [val, setVal] = useState(String(initialQty || ''));

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const n = Math.max(1, Math.min(9999, Math.round(Number(val) || 1)));
          onConfirm(n);
        }}
        onClick={(e) => e.stopPropagation()}
        className="cb-float w-full max-w-xs overflow-hidden rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3">
          <h3 className="truncate text-sm font-bold text-[var(--cb-text)]">
            {isPending
              ? isRtl
                ? 'تحديد الكمية للمسح القادم (*)'
                : 'Next Scan Multiplier (*)'
              : itemName}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 cb-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4">
          <input
            autoFocus
            type="number"
            min="1"
            max="9999"
            dir="ltr"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder="1"
            className="cb-input h-12 text-center font-mono text-xl font-bold tabular-nums"
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--cb-line)] px-4 py-3">
          <button type="button" onClick={onClose} className="cb-btn cb-btn-sm">
            {isRtl ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
            {isRtl ? 'تطبيق' : 'Apply'}
          </button>
        </div>
      </form>
    </div>
  );
}
