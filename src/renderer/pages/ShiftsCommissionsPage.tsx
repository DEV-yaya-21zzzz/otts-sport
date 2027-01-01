import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Lock,
  Printer,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import type { AppSettings, CashShift, Coach, CoachPayout, Invoice, User } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { Segmented } from '../components/ui/corbel-primitives';
import {
  buildShiftThermalHtml,
  computeCoachCommissionSummary,
  computeShiftTotals,
  computeShiftVariance,
  nowIsoDateTime,
  todayIsoDate,
} from '../utils/gymOpsEngine';
import { genOpsId, loadGymOps, saveGymOps } from '../utils/gymOpsStore';
import { loadGymExpenses, saveGymExpenses, type PaperWidthMm } from '../utils/gymStore';
import { formatDzd } from '../utils/format';

export function ShiftsCommissionsPage({
  user,
  settings,
  defaultPaperWidth = 85,
  toast,
}: {
  user: User;
  settings: AppSettings;
  defaultPaperWidth?: PaperWidthMm;
  toast: (text: string) => void;
}) {
  const { isRtl } = useLocale();
  const isAdmin = user.role === 'admin';
  const [tab, setTab] = useState<'shifts' | 'commissions'>('shifts');
  const [ops, setOps] = useState(() => loadGymOps());
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState(() => loadGymExpenses());

  const [openFloat, setOpenFloat] = useState('2000');
  const [openModal, setOpenModal] = useState(false);

  const [closeModal, setCloseModal] = useState(false);
  const [countedCash, setCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  const [payoutModal, setPayoutModal] = useState<{
    coach: Coach;
    due: number;
    amount: string;
    note: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    const invs = await window.api.invoices.list(todayIsoDate()).catch(() => []);
    setInvoices(invs);
    setExpenses(loadGymExpenses());
  }, []);

  useEffect(() => {
    loadData();
    const onOps = () => setOps(loadGymOps());
    window.addEventListener('otts-ops-updated', onOps);
    return () => window.removeEventListener('otts-ops-updated', onOps);
  }, [loadData]);

  const updateOps = (updater: (prev: typeof ops) => typeof ops) => {
    const next = updater(ops);
    saveGymOps(next);
    setOps(next);
  };

  const openShift = useMemo(
    () => ops.shifts.find((s) => s.status === 'open') ?? null,
    [ops.shifts]
  );

  const liveTotals = useMemo(() => {
    if (!openShift) return null;
    return computeShiftTotals(openShift, invoices, expenses);
  }, [openShift, invoices, expenses]);

  const closedShifts = useMemo(
    () => ops.shifts.filter((s) => s.status === 'closed'),
    [ops.shifts]
  );

  const commissionRows = useMemo(() => {
    return ops.coaches.map((coach) => ({
      coach,
      summary: computeCoachCommissionSummary(coach, ops.classes, ops.payouts),
    }));
  }, [ops.coaches, ops.classes, ops.payouts]);

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (openShift) return;
    const floatVal = Math.max(0, Math.round(Number(openFloat) || 0));
    const created: CashShift = {
      id: genOpsId('shf'),
      status: 'open',
      opened_by_id: user.id,
      opened_by_name: user.name,
      opened_at: nowIsoDateTime(),
      opening_float: floatVal,
      invoice_count: 0,
      cash_sales: 0,
      credit_sales: 0,
      discounts_total: 0,
      expenses_total: 0,
      expected_cash: floatVal,
      counted_cash: null,
      variance: null,
    };
    updateOps((prev) => ({ ...prev, shifts: [created, ...prev.shifts] }));
    setOpenModal(false);
    toast(isRtl ? 'تم فتح المناوبة بنجاح' : 'Shift opened');
  };

  const handleCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!openShift || !liveTotals) return;
    const counted = Math.max(0, Math.round(Number(countedCash) || 0));
    const { variance } = computeShiftVariance(counted, liveTotals.expected_cash);
    const closedShift: CashShift = {
      ...openShift,
      status: 'closed',
      closed_by_name: user.name,
      closed_at: nowIsoDateTime(),
      ...liveTotals,
      counted_cash: counted,
      variance,
      notes: closeNotes.trim() || undefined,
    };
    updateOps((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) => (s.id === openShift.id ? closedShift : s)),
    }));
    setCloseModal(false);
    setCountedCash('');
    setCloseNotes('');
    toast(isRtl ? 'تم إغلاق الصندوق وحفظ تقرير Z-Report' : 'Shift closed and Z-Report saved');
  };

  const handlePrintZReport = (shift: CashShift) => {
    const html = buildShiftThermalHtml(shift, settings.gym_name, defaultPaperWidth);
    window.api.print.printHtml(html, defaultPaperWidth);
  };

  const handleConfirmPayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutModal || !isAdmin) return;
    const amount = Math.round(Number(payoutModal.amount) || 0);
    if (amount <= 0) return;

    const payout: CoachPayout = {
      id: genOpsId('pay'),
      coach_id: payoutModal.coach.id,
      coach_name: payoutModal.coach.full_name,
      amount,
      paid_on: todayIsoDate(),
      note: payoutModal.note.trim() || undefined,
      recorded_by: user.name,
    };

    // Sync payout automatically to Gym Expenses ledger
    const currentExpenses = loadGymExpenses();
    const nextExpenses = [
      {
        id: genOpsId('exp'),
        date: payout.paid_on,
        category: 'salaries' as const,
        title: `عمولة المدرب: ${payout.coach_name}`,
        amount,
        note: payout.note,
      },
      ...currentExpenses,
    ];
    saveGymExpenses(nextExpenses);
    setExpenses(nextExpenses);

    updateOps((prev) => ({ ...prev, payouts: [payout, ...prev.payouts] }));
    setPayoutModal(null);
    toast(isRtl ? `تم صرف ${formatDzd(amount)} وتسجيلها ضمن مصاريف الصالة` : 'Payout recorded as expense');
  };

  const liveVariancePreview =
    liveTotals && countedCash !== ''
      ? computeShiftVariance(Number(countedCash) || 0, liveTotals.expected_cash)
      : null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="cb-pane flex flex-wrap items-center justify-between gap-3 p-3.5">
        <Segmented
          small
          label="Shifts tab"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'shifts', label: isRtl ? 'الصندوق والمناوبات (Z-Report)' : 'Cash Shifts & Z-Report' },
            { id: 'commissions', label: isRtl ? 'عمولات المدربين' : 'Coach Commissions' },
          ]}
        />

        {tab === 'shifts' && (
          <div className="flex items-center gap-2">
            {!openShift ? (
              <button
                type="button"
                onClick={() => setOpenModal(true)}
                className="cb-btn cb-btn-sport h-9 px-4 text-xs"
              >
                <Unlock className="h-4 w-4" />
                {isRtl ? 'فتح مناوبة جديدة' : 'Open Shift'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCountedCash(String(liveTotals?.expected_cash ?? 0));
                  setCloseModal(true);
                }}
                className="cb-btn cb-btn-sport h-9 px-4 text-xs"
              >
                <Lock className="h-4 w-4" />
                {isRtl ? 'إغلاق الصندوق (Z-Report)' : 'Close Register'}
              </button>
            )}
          </div>
        )}
      </div>

      {tab === 'shifts' ? (
        <div className="space-y-4">
          {/* Active Open Shift Panel */}
          {openShift && liveTotals ? (
            <section className="cb-pane space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[var(--cb-up)]">
                    {isRtl ? 'مناوبة مفتوحة حالياً' : 'Shift Currently Open'}
                  </div>
                  <h2 className="text-base font-extrabold text-[var(--cb-text)]">
                    {openShift.opened_by_name} ·{' '}
                    <span className="font-mono text-xs cb-muted" dir="ltr">
                      {openShift.opened_at.slice(0, 16)}
                    </span>
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handlePrintZReport({
                      ...openShift,
                      ...liveTotals,
                      counted_cash: null,
                      variance: null,
                    })
                  }
                  className="cb-btn cb-btn-sm"
                >
                  <Printer className="h-4 w-4" />
                  {isRtl ? 'طباعة جرد مبدئي' : 'Print Snapshot'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <div className="cb-well rounded-xl p-3.5">
                  <div className="cb-faint text-xs font-bold">{isRtl ? 'عهدة البداية' : 'Opening Float'}</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums">{formatDzd(openShift.opening_float)}</div>
                </div>
                <div className="cb-well rounded-xl p-3.5">
                  <div className="cb-faint text-xs font-bold">{isRtl ? `كاش (${liveTotals.invoice_count} فاتورة)` : 'Cash Sales'}</div>
                  <div className="mt-1 text-lg font-extrabold text-[var(--cb-primary)] tabular-nums">
                    {formatDzd(liveTotals.cash_sales)}
                  </div>
                </div>
                <div className="cb-well rounded-xl p-3.5">
                  <div className="cb-faint text-xs font-bold">{isRtl ? 'الديون المسجلة' : 'Credit Sales'}</div>
                  <div className="mt-1 text-lg font-extrabold text-[var(--cb-warn)] tabular-nums">
                    {formatDzd(liveTotals.credit_sales)}
                  </div>
                </div>
                <div className="cb-well rounded-xl p-3.5">
                  <div className="cb-faint text-xs font-bold">{isRtl ? 'مصاريف اليوم' : 'Expenses'}</div>
                  <div className="mt-1 text-lg font-extrabold text-[var(--cb-down)] tabular-nums">
                    {liveTotals.expenses_total > 0 ? (
                      <span dir="ltr" className="inline-block">
                        -{formatDzd(liveTotals.expenses_total)}
                      </span>
                    ) : (
                      formatDzd(0)
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--cb-primary)]/30 bg-[var(--cb-primary-soft)] p-3.5">
                  <div className="text-xs font-bold text-[var(--cb-primary)]">
                    {isRtl ? 'المتوقع بالدرج الآن' : 'Expected in Drawer'}
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-[var(--cb-primary)] tabular-nums">
                    {formatDzd(liveTotals.expected_cash)}
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <section className="cb-pane flex flex-col items-center justify-center gap-3 p-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]">
                <Wallet className="h-6 w-6" />
              </span>
              <h2 className="text-base font-extrabold">{isRtl ? 'لا توجد مناوبة مفتوحة حالياً' : 'No Open Shift'}</h2>
              <p className="cb-muted max-w-md text-xs">
                {isRtl
                  ? 'افتح مناوبة جديدة وحدد عهدة البداية لتتبع كل المبيعات والمصاريف وإصدار تقرير إغلاق الصندوق (Z-Report).'
                  : 'Open a shift with an opening float to track sales, expenses, and drawer variance.'}
              </p>
              <button type="button" onClick={() => setOpenModal(true)} className="cb-btn cb-btn-sport cb-btn-sm mt-1">
                <Unlock className="h-4 w-4" />
                {isRtl ? 'فتح أول مناوبة' : 'Open Shift'}
              </button>
            </section>
          )}

          {/* Archived Z-Reports Table */}
          <section className="cb-pane overflow-hidden">
            <div className="border-b border-[var(--cb-line)] px-5 py-3.5">
              <h3 className="text-sm font-extrabold">{isRtl ? 'أرشيف تقارير إغلاق الصندوق (Z-Reports)' : 'Z-Report Archive'}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                  <tr>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الموظف' : 'Staff'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الفترة' : 'Window'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المتوقع' : 'Expected'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المعدود' : 'Counted'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الفارق' : 'Variance'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'طباعة' : 'Print'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cb-line)]">
                  {closedShifts.map((sh) => {
                    const v = sh.variance ?? 0;
                    const vClass =
                      v === 0
                        ? 'text-[var(--cb-up)]'
                        : v > 0
                          ? 'text-[var(--cb-warn)]'
                          : 'text-[var(--cb-down)]';
                    const vLabel =
                      v === 0
                        ? isRtl
                          ? 'مطابق'
                          : 'Balanced'
                        : v > 0
                          ? `${isRtl ? 'زيادة' : 'Surplus'} +${formatDzd(v)}`
                          : `${isRtl ? 'عجز' : 'Shortage'} ${formatDzd(v)}`;
                    return (
                      <tr key={sh.id} className="cb-row">
                        <td className="px-4 py-3 font-bold">{sh.opened_by_name}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums" dir="ltr">
                          {sh.opened_at.slice(5, 16)} → {sh.closed_at?.slice(11, 16) || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold tabular-nums">{formatDzd(sh.expected_cash)}</td>
                        <td className="px-4 py-3 text-xs font-bold tabular-nums">{formatDzd(sh.counted_cash ?? 0)}</td>
                        <td className={`px-4 py-3 text-xs font-bold tabular-nums ${vClass}`}>{vLabel}</td>
                        <td className="px-4 py-3">
                          <button type="button" onClick={() => handlePrintZReport(sh)} className="cb-btn h-8 px-3 text-xs">
                            <Printer className="h-3.5 w-3.5" />
                            {defaultPaperWidth}mm
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {closedShifts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="cb-muted px-4 py-10 text-center text-sm">
                        {isRtl ? 'لا توجد إغلاقات مؤرشفة بعد.' : 'No closed shifts yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="cb-pane overflow-hidden">
            <div className="border-b border-[var(--cb-line)] px-5 py-3.5">
              <h2 className="text-sm font-extrabold">{isRtl ? 'مستحقات وعمولات المدربين' : 'Coach Commissions Ledger'}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                  <tr>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المدرب' : 'Coach'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الحصص / الحضور' : 'Classes / Attended'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'إجمالي المكتسب' : 'Earned'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المصروف' : 'Paid'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المتبقي للصرف' : 'Balance Due'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cb-line)]">
                  {commissionRows.map(({ coach, summary }) => (
                    <tr key={coach.id} className="cb-row">
                      <td className="px-4 py-3 font-bold">{coach.full_name}</td>
                      <td className="px-4 py-3 text-xs tabular-nums" dir="ltr">
                        {summary.classes_count} · {summary.attended_count}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold tabular-nums">{formatDzd(summary.earned_total)}</td>
                      <td className="px-4 py-3 text-xs cb-muted tabular-nums">{formatDzd(summary.paid_total)}</td>
                      <td className="px-4 py-3 text-sm font-extrabold text-[var(--cb-primary)] tabular-nums">
                        {formatDzd(summary.balance_due)}
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin && summary.balance_due > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayoutModal({
                                coach,
                                due: summary.balance_due,
                                amount: String(summary.balance_due),
                                note: '',
                              })
                            }
                            className="cb-btn cb-btn-sport h-8 px-3 text-xs"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            {isRtl ? 'صرف عمولة' : 'Pay Out'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {commissionRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="cb-muted px-4 py-10 text-center text-sm">
                        {isRtl ? 'أضف مدربين وحصصاً من قسم المدربين والحصص لاحتساب العمولات تلقائياً.' : 'No coaches found.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {ops.payouts.length > 0 && (
            <div className="cb-pane overflow-hidden">
              <div className="border-b border-[var(--cb-line)] px-5 py-3.5">
                <h3 className="text-sm font-extrabold">{isRtl ? 'سجل الصرفيات المسجلة' : 'Payout History'}</h3>
              </div>
              <div className="divide-y divide-[var(--cb-line)]">
                {ops.payouts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-5 py-3 text-sm">
                    <div>
                      <span className="font-bold">{p.coach_name}</span>
                      <span className="cb-faint ms-2 text-xs tabular-nums" dir="ltr">
                        · {p.paid_on}
                      </span>
                    </div>
                    <span className="font-extrabold text-[var(--cb-down)] tabular-nums">-{formatDzd(p.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Open Shift Modal */}
      {openModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleOpenShift} className="cb-float w-full max-w-sm space-y-4 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'فتح مناوبة جديدة' : 'Open Shift'}</h3>
              <button type="button" onClick={() => setOpenModal(false)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'عهدة البداية النقدية (دج)' : 'Opening Float (DZD)'}</label>
              <input
                type="number"
                dir="ltr"
                min={0}
                required
                value={openFloat}
                onChange={(e) => setOpenFloat(e.target.value)}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpenModal(false)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تأكيد الفتح' : 'Start Shift'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Close Shift Modal */}
      {closeModal && liveTotals && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleCloseShift} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'إغلاق الصندوق (Z-Report)' : 'Close Register'}</h3>
              <button type="button" onClick={() => setCloseModal(false)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="cb-well flex items-center justify-between rounded-xl px-4 py-3 text-sm">
              <span className="cb-muted font-semibold">{isRtl ? 'المتوقع في الدرج:' : 'Expected:'}</span>
              <span className="font-extrabold tabular-nums">{formatDzd(liveTotals.expected_cash)}</span>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'المبلغ الفعلي المعدود في الدرج (دج) *' : 'Actual Counted Cash (DZD) *'}
              </label>
              <input
                type="number"
                dir="ltr"
                min={0}
                required
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                className="cb-input font-extrabold tabular-nums"
              />
            </div>
            {liveVariancePreview && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold tabular-nums ${
                  liveVariancePreview.state === 'balanced'
                    ? 'border-[var(--cb-up)]/30 bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                    : liveVariancePreview.state === 'surplus'
                      ? 'border-[var(--cb-warn)]/35 bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]'
                      : 'border-[var(--cb-down)]/35 bg-[var(--cb-down-soft)] text-[var(--cb-down)]'
                }`}
              >
                {liveVariancePreview.state === 'balanced'
                  ? isRtl
                    ? 'مطابق تماماً — لا يوجد فارق'
                    : 'Balanced — zero variance'
                  : liveVariancePreview.state === 'surplus'
                    ? isRtl
                      ? `زيادة في الصندوق: +${formatDzd(liveVariancePreview.variance)}`
                      : `Surplus: +${formatDzd(liveVariancePreview.variance)}`
                    : isRtl
                      ? `عجز في الصندوق: ${formatDzd(liveVariancePreview.variance)}`
                      : `Shortage: ${formatDzd(liveVariancePreview.variance)}`}
              </div>
            )}
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'ملاحظات الإغلاق' : 'Notes'}</label>
              <input
                type="text"
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCloseModal(false)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تأكيد الإغلاق وحفظ التقرير' : 'Close & Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Coach Payout Modal */}
      {payoutModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleConfirmPayout} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <h3 className="text-base font-extrabold">{isRtl ? 'صرف عمولة مدرب' : 'Record Coach Payout'}</h3>
            <div className="cb-well rounded-xl p-3 text-xs">
              <div className="font-bold">{payoutModal.coach.full_name}</div>
              <div className="cb-muted tabular-nums">
                {isRtl ? 'المبلغ المستحق:' : 'Balance Due:'} {formatDzd(payoutModal.due)}
              </div>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'المبلغ المصروف (دج) *' : 'Amount (DZD) *'}</label>
              <input
                type="number"
                dir="ltr"
                min={1}
                required
                value={payoutModal.amount}
                onChange={(e) => setPayoutModal({ ...payoutModal, amount: e.target.value })}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'ملاحظة' : 'Note'}</label>
              <input
                type="text"
                value={payoutModal.note}
                onChange={(e) => setPayoutModal({ ...payoutModal, note: e.target.value })}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayoutModal(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تأكيد الصرف' : 'Confirm Payout'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
