import { useEffect, useState } from 'react';
import { X, Printer } from 'lucide-react';
import type { AppSettings, Invoice, Member, Plan } from '../../shared/types';
import { formatDzd } from '../utils/format';

interface RenewModalProps {
  member: Member;
  settings: AppSettings;
  onClose: () => void;
  onRenewed: () => void;
}

export function RenewModal({ member, settings, onClose, onRenewed }: RenewModalProps) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'credit' | 'mixed'>('cash');
  const [paidAmount, setPaidAmount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [completedInvoice, setCompletedInvoice] = useState<Invoice | null>(null);

  useEffect(() => {
    window.api.plans.list(false).then((list) => {
      setPlans(list);
      if (list[0]) {
        setSelectedPlanId(list[0].id);
        setPaidAmount(list[0].price);
      }
    });
  }, []);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? null;
  const total = Math.max(0, (selectedPlan?.price ?? 0) - discount);

  useEffect(() => {
    if (paymentMethod === 'cash') setPaidAmount(total);
    else if (paymentMethod === 'credit') setPaidAmount(0);
  }, [paymentMethod, total]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setSaving(true);
    setError('');
    try {
      const inv = await window.api.subscriptions.renew({
        member_id: member.id,
        plan_id: selectedPlan.id,
        discount_amount: discount,
        payment_method: paymentMethod,
        paid_amount: paymentMethod === 'mixed' ? paidAmount : undefined,
      });
      setCompletedInvoice(inv);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handlePrintReceipt = async () => {
    if (!completedInvoice) return;
    const html = await window.api.print.receiptHtml(completedInvoice.id);
    await window.api.print.printHtml(html, 80);
    onRenewed();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
      <div className="cb-float w-full max-w-lg rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-5 py-4">
          <h2 className="text-base font-bold text-[var(--cb-text)]">
            {completedInvoice ? 'تم تجديد الاشتراك' : `تجديد اشتراك: ${member.full_name}`}
          </h2>
          <button
            type="button"
            onClick={completedInvoice ? onRenewed : onClose}
            className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {completedInvoice ? (
          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-4 text-sm">
              <div className="font-semibold text-[var(--cb-text)]">
                فاتورة رقم <span className="inline-block font-mono" dir="ltr">{completedInvoice.number}</span>
              </div>
              <div className="mt-1 cb-muted tabular-nums">
                الإجمالي: <strong className="text-[var(--cb-text)]">{formatDzd(completedInvoice.total)}</strong>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={onRenewed} className="cb-btn cb-btn-ghost cb-btn-sm">
                إغلاق
              </button>
              <button type="button" onClick={handlePrintReceipt} className="cb-btn cb-btn-sport cb-btn-sm">
                <Printer size={14} />
                طباعة وصل حراري
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            {error && (
              <div className="rounded-lg border border-[var(--cb-down)]/30 bg-[var(--cb-down-soft)] px-3 py-2 text-sm text-[var(--cb-down)]">
                {error}
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-semibold cb-muted">اختر فئة الاشتراك</label>
              <div className="grid gap-2">
                {plans.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setSelectedPlanId(p.id)}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-right transition ${
                      selectedPlanId === p.id
                        ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)]'
                        : 'border-[var(--cb-line)] bg-[var(--cb-surface)] hover:bg-[var(--cb-surface-2)]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-[var(--cb-text)]">{p.name}</div>
                      <div className="mt-0.5 text-xs cb-muted tabular-nums">
                        {p.sessions ? `${p.sessions} حصة` : 'حصص غير محدودة'} · صلاحية {p.validity_days} يوم · حد يومي{' '}
                        {p.max_sessions_per_day ?? 'مفتوح'}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-[var(--cb-primary)] tabular-nums">
                      {formatDzd(p.price)}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold cb-muted">خصم (دج)</label>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
                  className="cb-input tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold cb-muted">طريقة الدفع</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'credit' | 'mixed')}
                  className="cb-input"
                >
                  <option value="cash">نقداً (كاش)</option>
                  {settings.credit_enabled && <option value="credit">كريدي (دين كامل)</option>}
                  {settings.credit_enabled && <option value="mixed">دفع جزئي + كريدي</option>}
                </select>
              </div>
            </div>

            {paymentMethod === 'mixed' && settings.credit_enabled && (
              <div>
                <label className="mb-1 block text-xs font-semibold cb-muted">المبلغ المدفوع الآن (دج)</label>
                <input
                  type="number"
                  min={0}
                  max={total}
                  dir="ltr"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Math.min(total, Math.max(0, Number(e.target.value))))}
                  className="cb-input tabular-nums"
                />
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl bg-[var(--cb-surface-2)] border border-[var(--cb-line)] px-4 py-3">
              <span className="text-sm font-medium cb-muted">المبلغ الإجمالي</span>
              <span className="text-lg font-bold text-[var(--cb-text)] tabular-nums">{formatDzd(total)}</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="cb-btn cb-btn-ghost cb-btn-sm">
                إلغاء
              </button>
              <button type="submit" disabled={saving || !selectedPlan} className="cb-btn cb-btn-sport cb-btn-sm">
                {saving ? 'جاري الحفظ...' : 'تأكيد التجديد'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
