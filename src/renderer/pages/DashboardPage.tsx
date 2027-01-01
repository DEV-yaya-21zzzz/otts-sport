import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  Boxes,
  CalendarClock,
  PauseCircle,
  RefreshCw,
  ScanBarcode,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppSettings, DashboardSummary, Invoice, Member, User } from '../../shared/types';
import type { TabId } from '../App';
import { useLocale } from '../context/LocaleContext';
import { RenewModal } from '../components/RenewModal';
import { ActionDialog } from '../components/ui/corbel-primitives';
import { loadGymOps } from '../utils/gymOpsStore';
import { todayIsoDate } from '../utils/gymOpsEngine';
import { formatDzd, formatTime } from '../utils/format';

interface DashboardPageProps {
  user: User;
  settings: AppSettings;
  onNavigate: (tab: TabId) => void;
  onDataChanged: () => void;
  toast: (text: string) => void;
}

export function DashboardPage({ user, settings, onNavigate, onDataChanged, toast }: DashboardPageProps) {
  const { isRtl } = useLocale();
  const [period, setPeriod] = useState<'today' | '7d' | 'month'>('7d');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [voidVisitId, setVoidVisitId] = useState<number | null>(null);
  const [opsSnap, setOpsSnap] = useState(() => loadGymOps());

  const loadData = useCallback(async () => {
    const [sum, invs] = await Promise.all([
      window.api.dashboard.getSummary(),
      window.api.invoices.list(),
    ]);
    setSummary(sum);
    setInvoices(invs.filter((i) => i.status === 'paid'));
    setOpsSnap(loadGymOps());
  }, []);

  useEffect(() => {
    loadData();
    const onOps = () => setOpsSnap(loadGymOps());
    window.addEventListener('otts-ops-updated', onOps);
    return () => window.removeEventListener('otts-ops-updated', onOps);
  }, [loadData]);

  const opsHighlights = useMemo(() => {
    const today = todayIsoDate();
    const todayClasses = opsSnap.classes.filter((c) => c.date === today && c.status !== 'cancelled').length;
    const openShift = opsSnap.shifts.find((s) => s.status === 'open') ?? null;
    const frozenCount = opsSnap.freezes.filter((f) => f.status === 'active').length;
    return { todayClasses, openShift, frozenCount };
  }, [opsSnap]);

  // Compute real period buckets for the SVG revenue area chart (zero fabricated numbers)
  const chartPoints = useMemo(() => {
    const daysCount = period === 'today' ? 1 : period === '7d' ? 7 : 14;
    const buckets: Array<{ label: string; value: number }> = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (period === 'today') {
      const todayIso = today.toISOString().slice(0, 10);
      for (let h = 8; h <= 22; h += 2) {
        const val = invoices
          .filter((inv) => {
            if (inv.created_at.slice(0, 10) !== todayIso) return false;
            const hr = Number(inv.created_at.slice(11, 13)) || 0;
            return hr >= h && hr < h + 2;
          })
          .reduce((s, inv) => s + inv.total, 0);
        buckets.push({ label: `${String(h).padStart(2, '0')}:00`, value: val });
      }
      return buckets;
    }

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const total = invoices
        .filter((inv) => inv.created_at.slice(0, 10) === iso)
        .reduce((s, inv) => s + inv.total, 0);
      buckets.push({ label: iso.slice(5), value: total });
    }
    return buckets;
  }, [invoices, period]);

  const periodRevenue = useMemo(() => chartPoints.reduce((s, p) => s + p.value, 0), [chartPoints]);
  const maxChartVal = useMemo(() => Math.max(1000, ...chartPoints.map((p) => p.value)), [chartPoints]);

  const chartSvg = useMemo(() => {
    const W = 760;
    const H = 200;
    const padX = 28;
    const padY = 20;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;
    const pts = chartPoints.map((p, idx) => {
      const x = chartPoints.length > 1 ? padX + (idx / (chartPoints.length - 1)) * innerW : W / 2;
      const y = padY + innerH - (p.value / maxChartVal) * innerH;
      return { x, y, ...p };
    });
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath =
      pts.length > 0
        ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
        : '';
    return { W, H, padY, innerH, pts, linePath, areaPath };
  }, [chartPoints, maxChartVal]);

  const handleConfirmVoid = async (reason: string) => {
    if (voidVisitId === null) return;
    await window.api.checkin.voidVisit(voidVisitId, reason);
    setVoidVisitId(null);
    toast(isRtl ? 'تم إلغاء الحصة وإرجاعها للمشترك' : 'Visit voided and session restored');
    await loadData();
    onDataChanged();
  };

  const kpis = [
    {
      label: isRtl ? 'مداخيل اليوم (كاش)' : 'Today Revenue',
      value: formatDzd(summary?.today_revenue ?? 0),
      sub: isRtl
        ? `إجمالي الفترة: ${formatDzd(periodRevenue)}`
        : `Period total: ${formatDzd(periodRevenue)}`,
      icon: Wallet,
      iconBg: 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]',
      target: 'invoices' as TabId,
    },
    {
      label: isRtl ? 'المشتركون النشطون' : 'Active Members',
      value: String(summary?.active_members ?? 0),
      sub: isRtl
        ? `قاربت الانتهاء: ${summary?.expiring_soon.length ?? 0}`
        : `Expiring soon: ${summary?.expiring_soon.length ?? 0}`,
      icon: Users,
      iconBg: 'bg-[var(--cb-up-soft)] text-[var(--cb-up)]',
      target: 'members' as TabId,
    },
    {
      label: isRtl ? 'دخول اليوم' : 'Today Check-ins',
      value: String(summary?.today_checkins ?? 0),
      sub: isRtl
        ? `داخل القاعة الآن: ${summary?.estimated_inside ?? 0}`
        : `Inside gym now: ${summary?.estimated_inside ?? 0}`,
      icon: ScanBarcode,
      iconBg: 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]',
      target: 'checkin' as TabId,
    },
    {
      label: isRtl ? 'تنبيهات المخزون' : 'Low Stock Alerts',
      value: String(summary?.low_stock_count ?? 0),
      sub:
        (summary?.low_stock_count ?? 0) > 0
          ? isRtl
            ? 'منتجات عند الحد الأدنى'
            : 'Products below minimum'
          : isRtl
            ? 'المخزون متوفر وسليم'
            : 'All stock healthy',
      icon: Boxes,
      iconBg:
        (summary?.low_stock_count ?? 0) > 0
          ? 'bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]'
          : 'bg-[var(--cb-up-soft)] text-[var(--cb-up)]',
      target: 'stock' as TabId,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Top Action Bar matching ERP-OTTS-VII Dashboard */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface)] p-1">
          {([
            { id: 'today', label: isRtl ? 'اليوم' : 'Today' },
            { id: '7d', label: isRtl ? 'آخر 7 أيام' : '7 Days' },
            { id: 'month', label: isRtl ? '14 يوم' : '14 Days' },
          ] as const).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                period === p.id
                  ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                  : 'cb-muted hover:text-[var(--cb-text)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={loadData} className="cb-btn cb-btn-sm">
            <RefreshCw className="h-3.5 w-3.5" />
            {isRtl ? 'تحديث' : 'Refresh'}
          </button>
          <button type="button" onClick={() => onNavigate('checkin')} className="cb-btn cb-btn-sm">
            <ScanBarcode className="h-4 w-4 text-[var(--cb-primary)]" />
            {isRtl ? 'مسح الدخول (3D)' : 'Card Check-in'}
          </button>
          <button type="button" onClick={() => onNavigate('pos')} className="cb-btn cb-btn-sport cb-btn-sm">
            <ShoppingCart className="h-4 w-4" />
            {isRtl ? 'فتح نقطة البيع' : 'Open POS'}
          </button>
        </div>
      </div>

      {summary?.clock_warning && (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--cb-down)]/30 bg-[var(--cb-down-soft)] px-4 py-3 text-sm font-semibold text-[var(--cb-down)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {isRtl
            ? 'تنبيه أمني: ساعة الحاسوب رجعت إلى الوراء. يرجى التأكد من التاريخ والوقت.'
            : 'Security warning: system clock moved backwards.'}
        </div>
      )}

      {/* 4 Big KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => onNavigate(k.target)}
              className="cb-pane flex flex-col justify-between gap-4 p-4 text-start transition hover:border-[var(--cb-primary)]/45"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <span className="cb-muted text-xs font-bold">{k.label}</span>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${k.iconBg}`}>
                  <Icon className="h-4 w-4" strokeWidth={1.9} />
                </span>
              </div>
              <div className="w-full">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold tracking-tight text-[var(--cb-text)] tabular-nums">
                    {k.value}
                  </span>
                  <ArrowUpLeft className="h-4 w-4 cb-faint" />
                </div>
                <div className="cb-faint mt-1 text-xs">{k.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Operational Highlights Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('coaches')}
          className="cb-pane flex items-center justify-between gap-3 px-4 py-3 text-start transition hover:border-[var(--cb-primary)]/45"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]">
              <CalendarClock className="h-4 w-4" />
            </span>
            <div>
              <div className="cb-faint text-xs font-semibold">{isRtl ? 'الحصص الجماعية اليوم' : 'Classes Today'}</div>
              <div className="text-sm font-extrabold tabular-nums">
                {opsHighlights.todayClasses} {isRtl ? 'حصة مجدولة' : 'scheduled'}
              </div>
            </div>
          </div>
          <ArrowUpLeft className="h-4 w-4 cb-faint" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shifts')}
          className="cb-pane flex items-center justify-between gap-3 px-4 py-3 text-start transition hover:border-[var(--cb-primary)]/45"
        >
          <div className="flex items-center gap-3">
            <span
              className={`grid h-9 w-9 place-items-center rounded-xl ${
                opsHighlights.openShift
                  ? 'bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                  : 'bg-[var(--cb-well)] cb-muted'
              }`}
            >
              <Wallet className="h-4 w-4" />
            </span>
            <div>
              <div className="cb-faint text-xs font-semibold">{isRtl ? 'حالة صندوق الاستقبال' : 'Cash Shift'}</div>
              <div className="text-sm font-extrabold">
                {opsHighlights.openShift
                  ? isRtl
                    ? `مفتوحة · ${opsHighlights.openShift.opened_by_name}`
                    : `Open · ${opsHighlights.openShift.opened_by_name}`
                  : isRtl
                    ? 'مغلقة — اضغط للفتح'
                    : 'Closed — open shift'}
              </div>
            </div>
          </div>
          <ArrowUpLeft className="h-4 w-4 cb-faint" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('subs_ops')}
          className="cb-pane flex items-center justify-between gap-3 px-4 py-3 text-start transition hover:border-[var(--cb-primary)]/45"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]">
              <PauseCircle className="h-4 w-4" />
            </span>
            <div>
              <div className="cb-faint text-xs font-semibold">{isRtl ? 'الاشتراكات المجمّدة' : 'Frozen Plans'}</div>
              <div className="text-sm font-extrabold tabular-nums">
                {opsHighlights.frozenCount} {isRtl ? 'اشتراك مجمّد' : 'frozen'}
              </div>
            </div>
          </div>
          <ArrowUpLeft className="h-4 w-4 cb-faint" />
        </button>
      </div>

      {/* Revenue Area Curve Chart (Lightweight Responsive SVG) */}
      <section className="cb-pane p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]">
              <TrendingUp className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[var(--cb-text)]">
                {isRtl ? 'منحنى مداخيل الصالة' : 'Gym Revenue Curve'}
              </h2>
              <p className="cb-faint text-xs">
                {period === 'today'
                  ? isRtl
                    ? 'المداخيل حسب الساعات لليوم'
                    : 'Hourly revenue today'
                  : isRtl
                    ? `إجمالي المداخيل الفعلية: ${formatDzd(periodRevenue)}`
                    : `Actual revenue: ${formatDzd(periodRevenue)}`}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[var(--cb-primary)] tabular-nums">
            {invoices.length} {isRtl ? 'فاتورة مدفوعة' : 'paid invoices'}
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartSvg.W} ${chartSvg.H}`}
            className="h-[190px] w-full min-w-[480px]"
            aria-label="Revenue chart"
          >
            <defs>
              <linearGradient id="gymRevGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--cb-primary)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--cb-primary)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = chartSvg.padY + chartSvg.innerH * (1 - t);
              return (
                <line
                  key={t}
                  x1={28}
                  y1={y}
                  x2={chartSvg.W - 28}
                  y2={y}
                  stroke="var(--cb-line)"
                  strokeDasharray="4 4"
                />
              );
            })}
            {chartSvg.areaPath && <path d={chartSvg.areaPath} fill="url(#gymRevGrad)" />}
            {chartSvg.linePath && (
              <path
                d={chartSvg.linePath}
                fill="none"
                stroke="var(--cb-primary)"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {chartSvg.pts.map((pt) => (
              <g key={pt.label}>
                <circle cx={pt.x} cy={pt.y} r="3.5" fill="var(--cb-primary)" />
                <text
                  x={pt.x}
                  y={chartSvg.H - 4}
                  textAnchor="middle"
                  fill="var(--cb-faint)"
                  fontSize="10"
                >
                  {pt.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </section>

      {/* Recent Check-ins + Expiring Soon */}
      <div className="grid grid-cols-12 gap-4">
        <section className="cb-pane col-span-12 overflow-hidden lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[var(--cb-text)]">
              {isRtl ? 'آخر عمليات الدخول المسجلة' : 'Recent Check-ins'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('checkin')}
              className="text-xs font-bold text-[var(--cb-primary)] hover:underline"
            >
              {isRtl ? 'فتح بوابة المسح (3D)' : 'Open 3D Scanner'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="bg-[var(--cb-surface-2)] text-xs font-semibold cb-muted">
                <tr>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'الوقت' : 'Time'}</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'المشترك' : 'Member'}</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'الاشتراك' : 'Plan'}</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'الحالة' : 'Status'}</th>
                  {user.role === 'admin' && (
                    <th className="px-4 py-2.5 text-start">{isRtl ? 'إجراء' : 'Action'}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-line)]">
                {(summary?.recent_visits ?? []).map((v) => (
                  <tr key={v.id} className={`cb-row ${v.voided ? 'opacity-50 line-through' : ''}`}>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      <span dir="ltr">{formatTime(v.checked_in_at)}</span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--cb-text)]">{v.member_name}</td>
                    <td className="px-4 py-3 text-xs cb-muted">{v.plan_name}</td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {v.voided ? (
                        <span className="text-[var(--cb-down)]">{isRtl ? 'ملغاة' : 'Voided'}</span>
                      ) : (
                        <span className="text-[var(--cb-up)]">{isRtl ? 'مسجلة' : 'Checked in'}</span>
                      )}
                    </td>
                    {user.role === 'admin' && (
                      <td className="px-4 py-3">
                        {!v.voided && (
                          <button
                            type="button"
                            onClick={() => setVoidVisitId(v.id)}
                            className="text-xs font-semibold text-[var(--cb-down)] hover:underline"
                          >
                            {isRtl ? 'إلغاء' : 'Void'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {(summary?.recent_visits.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={5} className="cb-muted px-4 py-10 text-center text-sm">
                      {isRtl
                        ? 'لا توجد عمليات دخول بعد — افتح قسم مسح الدخول لمسح أول بطاقة.'
                        : 'No check-ins yet — open Card Check-in to scan.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="cb-pane col-span-12 overflow-hidden lg:col-span-4">
          <div className="border-b border-[var(--cb-line)] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[var(--cb-text)]">
              {isRtl ? 'اشتراكات قاربت الانتهاء' : 'Expiring Soon'}
            </h2>
          </div>
          <div className="divide-y divide-[var(--cb-line)]">
            {(summary?.expiring_soon ?? []).map((e) => (
              <div key={e.member_id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--cb-text)]">{e.member_name}</div>
                  <div className="cb-muted truncate text-xs">{e.plan_name}</div>
                </div>
                <span className="shrink-0 text-xs font-bold text-[var(--cb-warn)] tabular-nums">
                  {e.reason === 'sessions'
                    ? isRtl
                      ? `${e.sessions_remaining} حصص`
                      : `${e.sessions_remaining} left`
                    : e.ends_on}
                </span>
              </div>
            ))}
            {(summary?.expiring_soon.length ?? 0) === 0 && (
              <div className="cb-muted px-5 py-10 text-center text-sm">
                {isRtl ? 'لا توجد اشتراكات قريبة من الانتهاء' : 'No subscriptions expiring soon'}
              </div>
            )}
          </div>
        </section>
      </div>

      {renewMember && (
        <RenewModal
          member={renewMember}
          settings={settings}
          onClose={() => setRenewMember(null)}
          onRenewed={() => {
            setRenewMember(null);
            toast(isRtl ? 'تم تجديد الاشتراك بنجاح' : 'Subscription renewed');
            loadData();
            onDataChanged();
          }}
        />
      )}

      <ActionDialog
        open={voidVisitId !== null}
        title={isRtl ? 'إلغاء الحصة المسجلة' : 'Void Check-in Visit'}
        description={
          isRtl
            ? 'سيتم إرجاع الحصة تلقائياً لرصيد المشترك وحفظ الإلغاء باسمك.'
            : 'The session will be restored to the member subscription.'
        }
        label={isRtl ? 'سبب الإلغاء' : 'Reason'}
        defaultValue={isRtl ? 'خطأ في المسح' : 'Scan mistake'}
        confirmText={isRtl ? 'تأكيد الإلغاء' : 'Confirm Void'}
        cancelText={isRtl ? 'تراجع' : 'Cancel'}
        danger
        onConfirm={handleConfirmVoid}
        onClose={() => setVoidVisitId(null)}
      />
    </div>
  );
}
