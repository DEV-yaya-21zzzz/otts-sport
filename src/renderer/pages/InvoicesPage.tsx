import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, BarChart3, Plus, Printer, Receipt, Trash2, Wallet, X } from 'lucide-react';
import type { DayCloseSummary, Invoice, User } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { ActionDialog } from '../components/ui/corbel-primitives';
import { ReceiptModal } from '../components/ReceiptModal';
import {
  EXPENSE_CATEGORIES,
  loadGymExpenses,
  saveGymExpenses,
  type GymExpense,
  type GymExpenseCategory,
} from '../utils/gymStore';
import { formatDzd, formatTime } from '../utils/format';

type ReportTab = 'sales' | 'expenses';

export function InvoicesPage({ user, toast }: { user: User; toast: (t: string) => void }) {
  const { isRtl } = useLocale();
  const [tab, setTab] = useState<ReportTab>('sales');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [dayClose, setDayClose] = useState<DayCloseSummary | null>(null);
  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<Invoice | null>(null);

  const [expenses, setExpenses] = useState<GymExpense[]>(() => loadGymExpenses());
  const [showAddExp, setShowAddExp] = useState(false);
  const [expForm, setExpForm] = useState<{
    category: GymExpenseCategory;
    title: string;
    amount: number;
    note: string;
  }>({
    category: 'utilities',
    title: '',
    amount: 0,
    note: '',
  });

  useEffect(() => {
    saveGymExpenses(expenses);
  }, [expenses]);

  const load = useCallback(async () => {
    const [list, summary] = await Promise.all([
      window.api.invoices.list(date),
      window.api.invoices.getDayClose(date),
    ]);
    setInvoices(list);
    setDayClose(summary);
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    await window.api.invoices.void(voidTarget.id, reason);
    toast(isRtl ? `تم إلغاء الفاتورة ${voidTarget.number}` : `Voided ${voidTarget.number}`);
    setVoidTarget(null);
    load();
  };

  const dayExpenses = useMemo(() => expenses.filter((e) => e.date === date), [expenses, date]);
  const dayExpensesTotal = useMemo(() => dayExpenses.reduce((s, e) => s + e.amount, 0), [dayExpenses]);
  const allExpensesTotal = useMemo(() => expenses.reduce((s, e) => s + e.amount, 0), [expenses]);
  const netDay = (dayClose?.cash_total ?? 0) - dayExpensesTotal;

  const hourlyBars = useMemo(() => {
    const hours = [8, 10, 12, 14, 16, 18, 20, 22];
    return hours.map((h) => {
      const value = invoices
        .filter((i) => {
          if (i.status !== 'paid') return false;
          const hr = Number(i.created_at.slice(11, 13)) || 0;
          return hr >= h && hr < h + 2;
        })
        .reduce((s, i) => s + i.total, 0);
      return { label: `${String(h).padStart(2, '0')}:00`, value };
    });
  }, [invoices]);
  const maxBar = Math.max(500, ...hourlyBars.map((b) => b.value));

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.title.trim() || expForm.amount <= 0) return;
    setExpenses((prev) => [
      {
        id: String(Date.now()),
        date,
        category: expForm.category,
        title: expForm.title.trim(),
        amount: Math.round(expForm.amount),
        note: expForm.note.trim() || undefined,
      },
      ...prev,
    ]);
    setExpForm({ category: 'utilities', title: '', amount: 0, note: '' });
    setShowAddExp(false);
    toast(isRtl ? 'تم تسجيل المصروف بنجاح' : 'Expense recorded');
  };

  return (
    <div className="space-y-4">
      {/* ERP-OTTS-VII Pill Segmented Tabs (matches 16_reports_sales.png) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-2xl border border-[var(--cb-line)] bg-[var(--cb-surface)] p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setTab('sales')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'sales' ? 'bg-[var(--cb-primary)] text-white' : 'cb-muted hover:bg-[var(--cb-surface-2)]'
            }`}
          >
            <Receipt className="h-4 w-4" />
            {isRtl ? 'المبيعات والفواتير' : 'Sales & Invoices'}
          </button>
          <button
            type="button"
            onClick={() => setTab('expenses')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'expenses' ? 'bg-[var(--cb-primary)] text-white' : 'cb-muted hover:bg-[var(--cb-surface-2)]'
            }`}
          >
            <Wallet className="h-4 w-4" />
            {isRtl ? 'مصاريف الصالة' : 'Gym Expenses'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            dir="ltr"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="cb-input w-auto px-3.5 text-sm tabular-nums"
          />
          {tab === 'expenses' && (
            <button type="button" onClick={() => setShowAddExp(true)} className="cb-btn cb-btn-sport h-10 px-4">
              <Plus className="h-4 w-4" />
              {isRtl ? 'إضافة مصروف' : 'Add Expense'}
            </button>
          )}
        </div>
      </div>

      {tab === 'sales' ? (
        <>
          {dayClose && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="cb-pane p-4">
                <div className="cb-faint text-xs font-bold">{isRtl ? 'مداخيل الكاش' : 'Cash Revenue'}</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--cb-primary)] tabular-nums">
                  {formatDzd(dayClose.cash_total)}
                </div>
              </div>
              <div className="cb-pane p-4">
                <div className="cb-faint text-xs font-bold">{isRtl ? 'مصاريف اليوم' : 'Day Expenses'}</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--cb-down)] tabular-nums">
                  {formatDzd(dayExpensesTotal)}
                </div>
              </div>
              <div className="cb-pane p-4">
                <div className="cb-faint text-xs font-bold">{isRtl ? 'الصافي اليومي' : 'Net Day'}</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--cb-up)] tabular-nums">
                  {formatDzd(netDay)}
                </div>
              </div>
              <div className="cb-pane p-4">
                <div className="cb-faint text-xs font-bold">{isRtl ? 'إيراد الاشتراكات' : 'Subscriptions'}</div>
                <div className="mt-1 text-xl font-extrabold tabular-nums">
                  {formatDzd(dayClose.subscriptions_revenue)}
                </div>
              </div>
              <div className="cb-pane p-4">
                <div className="cb-faint text-xs font-bold">{isRtl ? 'الفواتير / الملغاة' : 'Paid / Void'}</div>
                <div className="mt-1 text-xl font-extrabold tabular-nums" dir="ltr">
                  {dayClose.invoice_count} / <span className="text-[var(--cb-down)]">{dayClose.void_count}</span>
                </div>
              </div>
            </div>
          )}

          {/* Hourly Revenue Bar Chart */}
          <section className="cb-pane p-5">
            <div className="mb-4 flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-[var(--cb-text)]">
                  {isRtl ? 'توزيع المداخيل بالساعة' : 'Hourly Revenue Breakdown'}
                </h2>
                <p className="cb-faint text-xs">{date}</p>
              </div>
            </div>
            <div className="grid h-36 grid-cols-8 items-end gap-2 sm:gap-4">
              {hourlyBars.map((b) => {
                const pct = Math.max(b.value > 0 ? 10 : 2, Math.round((b.value / maxBar) * 100));
                return (
                  <div key={b.label} className="flex h-full flex-col items-center justify-end gap-1.5">
                    <div
                      title={formatDzd(b.value)}
                      style={{ height: `${pct}%` }}
                      className={`w-full max-w-[34px] rounded-t-lg transition-all ${
                        b.value > 0 ? 'bg-[var(--cb-primary)]' : 'bg-[var(--cb-well)]'
                      }`}
                    />
                    <span className="cb-faint font-mono text-[10px]" dir="ltr">
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="cb-pane overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                  <tr>
                    <th className="px-4 py-3 text-start">{isRtl ? 'رقم الفاتورة' : 'Invoice #'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الوقت' : 'Time'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المشترك' : 'Member'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الموظف' : 'Staff'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الإجمالي' : 'Total'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الحالة' : 'Status'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'إجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cb-line)]">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className={`cb-row ${inv.status === 'void' ? 'opacity-55' : ''}`}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">
                        <span dir="ltr">{inv.number}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        <span dir="ltr">{formatTime(inv.created_at)}</span>
                      </td>
                      <td className="px-4 py-3">{inv.member_name || (isRtl ? 'زبون عابر' : 'Walk-in')}</td>
                      <td className="px-4 py-3 text-xs cb-muted">{inv.user_name}</td>
                      <td className="px-4 py-3 font-extrabold tabular-nums">{formatDzd(inv.total)}</td>
                      <td className="px-4 py-3">
                        {inv.status === 'void' ? (
                          <span className="rounded-full bg-[var(--cb-down-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--cb-down)]">
                            {isRtl ? 'ملغاة' : 'Voided'}
                          </span>
                        ) : inv.credit_amount > 0 ? (
                          <span className="rounded-full bg-[var(--cb-warn-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--cb-warn)]">
                            {isRtl ? 'كريدي/جزئي' : 'Partial'}
                          </span>
                        ) : (
                          <span className="rounded-full bg-[var(--cb-up-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--cb-up)]">
                            {isRtl ? 'مدفوعة' : 'Paid'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button onClick={() => setReceiptTarget(inv)} className="cb-btn h-8 px-3 text-xs">
                            <Printer size={13} />
                            {isRtl ? 'وصل' : 'Receipt'}
                          </button>
                          {user.role === 'admin' && inv.status === 'paid' && (
                            <button
                              onClick={() => setVoidTarget(inv)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--cb-down)]/30 px-3 text-xs font-bold text-[var(--cb-down)] hover:bg-[var(--cb-down-soft)]"
                            >
                              <Ban size={13} />
                              {isRtl ? 'إلغاء' : 'Void'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {invoices.length === 0 && (
                    <tr>
                      <td colSpan={7} className="cb-muted px-4 py-10 text-center text-sm">
                        {isRtl ? 'لا توجد فواتير في هذا اليوم' : 'No invoices on this date'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="cb-pane p-4">
              <div className="cb-faint text-xs font-bold">{isRtl ? 'مصاريف اليوم المحدد' : 'Selected Day'}</div>
              <div className="mt-1 text-2xl font-extrabold text-[var(--cb-down)] tabular-nums">
                {formatDzd(dayExpensesTotal)}
              </div>
            </div>
            <div className="cb-pane p-4">
              <div className="cb-faint text-xs font-bold">{isRtl ? 'إجمالي كل المصاريف' : 'All Expenses'}</div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums">{formatDzd(allExpensesTotal)}</div>
            </div>
            <div className="cb-pane p-4">
              <div className="cb-faint text-xs font-bold">{isRtl ? 'عدد السجلات' : 'Entries'}</div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums">{expenses.length}</div>
            </div>
          </div>

          <div className="cb-pane overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                  <tr>
                    <th className="px-4 py-3 text-start">{isRtl ? 'التاريخ' : 'Date'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'التصنيف' : 'Category'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'البيان' : 'Description'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المبلغ' : 'Amount'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cb-line)]">
                  {expenses.map((ex) => {
                    const cat = EXPENSE_CATEGORIES.find((c) => c.id === ex.category);
                    return (
                      <tr key={ex.id} className="cb-row">
                        <td className="px-4 py-3 font-mono text-xs tabular-nums" dir="ltr">
                          {ex.date}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold cb-muted">
                          {isRtl ? cat?.ar : cat?.en}
                        </td>
                        <td className="px-4 py-3 font-bold text-[var(--cb-text)]">{ex.title}</td>
                        <td className="px-4 py-3 font-extrabold text-[var(--cb-down)] tabular-nums">
                          {formatDzd(ex.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setExpenses((prev) => prev.filter((item) => item.id !== ex.id))}
                            className="cb-muted inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {expenses.length === 0 && (
                    <tr>
                      <td colSpan={5} className="cb-muted px-4 py-10 text-center text-sm">
                        {isRtl ? 'لا توجد مصاريف مسجلة بعد — اضغط "إضافة مصروف" لتتبع نفقات الصالة.' : 'No expenses recorded yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showAddExp && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleAddExpense} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'تسجيل مصروف تشغيلي' : 'Add Gym Expense'}</h3>
              <button type="button" onClick={() => setShowAddExp(false)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'التصنيف' : 'Category'}</label>
              <select
                value={expForm.category}
                onChange={(e) => setExpForm({ ...expForm, category: e.target.value as GymExpenseCategory })}
                className="cb-input"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isRtl ? c.ar : c.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الوصف *' : 'Title *'}</label>
              <input
                type="text"
                required
                value={expForm.title}
                onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                placeholder={isRtl ? 'مثال: صيانة جهاز المشي رقم 2' : 'e.g. Treadmill maintenance'}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'المبلغ (دج) *' : 'Amount (DZD) *'}</label>
              <input
                type="number"
                dir="ltr"
                required
                min={1}
                value={expForm.amount || ''}
                onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddExp(false)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ المصروف' : 'Save Expense'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ActionDialog
        open={Boolean(voidTarget)}
        title={isRtl ? `إلغاء الفاتورة ${voidTarget?.number}` : `Void Invoice ${voidTarget?.number}`}
        description={
          isRtl
            ? 'سيتم عكس حركة المخزون والنقاط والكريدي وإلغاء أي اشتراك مرتبط بهذه الفاتورة.'
            : 'Stock moves, loyalty points, credit balance, and linked subscriptions will be reversed.'
        }
        label={isRtl ? 'سبب الإلغاء' : 'Void Reason'}
        defaultValue={isRtl ? 'خطأ في الفوترة' : 'Billing mistake'}
        confirmText={isRtl ? 'تأكيد الإلغاء' : 'Confirm Void'}
        cancelText={isRtl ? 'تراجع' : 'Cancel'}
        danger
        onConfirm={handleConfirmVoid}
        onClose={() => setVoidTarget(null)}
      />

      {receiptTarget && (
        <ReceiptModal
          invoiceId={receiptTarget.id}
          invoiceNumber={receiptTarget.number}
          onClose={() => setReceiptTarget(null)}
        />
      )}
    </div>
  );
}
