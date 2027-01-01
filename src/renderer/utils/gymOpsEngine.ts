import type {
  BodyMetric,
  CashShift,
  ClassSession,
  Coach,
  CoachPayout,
  FullBackupPayload,
  Invoice,
  Member,
  SubscriptionFreeze,
  Visit,
} from '../../shared/types';
import type { GymExpense } from './gymStore';

// ─── Date Utilities ───────────────────────────────────────────────────────────

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowIsoDateTime(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function parseIsoDateMs(dateStr: string): number {
  const clean = dateStr.slice(0, 10);
  const ms = Date.parse(`${clean}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : NaN;
}

export function addDaysIso(dateStr: string, days: number): string {
  const ms = parseIsoDateMs(dateStr);
  if (!Number.isFinite(ms)) return dateStr;
  const d = new Date(ms);
  d.setUTCDate(d.getUTCDate() + Math.round(days));
  return d.toISOString().slice(0, 10);
}

export function diffDaysBetween(startIso: string, endIso: string): number {
  const startMs = parseIsoDateMs(startIso);
  const endMs = parseIsoDateMs(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.round((endMs - startMs) / 86400000);
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const diff = diffDaysBetween(startIso, endIso);
  return diff >= 0 ? diff + 1 : 0;
}

// ─── Subscription Freeze Engine ───────────────────────────────────────────────

export function isDateInFreeze(freeze: SubscriptionFreeze, refDate: string): boolean {
  if (freeze.status !== 'active') return false;
  const d = refDate.slice(0, 10);
  return d >= freeze.start_date.slice(0, 10) && d <= freeze.end_date.slice(0, 10);
}

export function findActiveFreezeForMember(
  freezes: SubscriptionFreeze[],
  memberId: number,
  refDate = todayIsoDate()
): SubscriptionFreeze | null {
  return (
    freezes.find(
      (f) => f.member_id === memberId && f.status === 'active' && isDateInFreeze(f, refDate)
    ) ?? null
  );
}

export function findActiveFreezeForSubscription(
  freezes: SubscriptionFreeze[],
  subscriptionId: number,
  refDate = todayIsoDate()
): SubscriptionFreeze | null {
  return (
    freezes.find(
      (f) => f.subscription_id === subscriptionId && f.status === 'active' && isDateInFreeze(f, refDate)
    ) ?? null
  );
}

export function computeFreezeExtensionDays(
  freeze: SubscriptionFreeze,
  resumedOnDate = todayIsoDate()
): number {
  const start = freeze.start_date.slice(0, 10);
  const plannedEnd = freeze.end_date.slice(0, 10);
  const resume = resumedOnDate.slice(0, 10);
  if (resume < start) return 0;
  const effectiveEnd = resume < plannedEnd ? resume : plannedEnd;
  return diffDaysInclusive(start, effectiveEnd);
}

export function validateFreezeInput(startDate: string, endDate: string): { ok: boolean; error?: string; days: number } {
  const startMs = parseIsoDateMs(startDate);
  const endMs = parseIsoDateMs(endDate);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { ok: false, error: 'تاريخ التجميد غير صالح', days: 0 };
  }
  if (endMs < startMs) {
    return { ok: false, error: 'تاريخ النهاية يجب أن يكون بعد أو يساوي تاريخ البداية', days: 0 };
  }
  const days = diffDaysInclusive(startDate, endDate);
  if (days > 180) {
    return { ok: false, error: 'الحد الأقصى للتجميد الواحد هو 180 يوماً', days: 0 };
  }
  return { ok: true, days };
}

// ─── Body Metrics & BMI Engine ────────────────────────────────────────────────

export function computeBmi(weightKg: number, heightCm: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || weightKg <= 0 || heightCm <= 0) {
    return null;
  }
  const hMeters = heightCm / 100;
  const bmi = weightKg / (hMeters * hMeters);
  return Math.round(bmi * 10) / 10;
}

export function classifyBmi(bmi: number | null): {
  key: 'unknown' | 'underweight' | 'normal' | 'overweight' | 'obese';
  ar: string;
  en: string;
} {
  if (bmi === null || !Number.isFinite(bmi)) {
    return { key: 'unknown', ar: 'غير محسوب', en: 'N/A' };
  }
  if (bmi < 18.5) return { key: 'underweight', ar: 'نقص وزن', en: 'Underweight' };
  if (bmi < 25) return { key: 'normal', ar: 'وزن طبيعي', en: 'Normal' };
  if (bmi < 30) return { key: 'overweight', ar: 'وزن زائد', en: 'Overweight' };
  return { key: 'obese', ar: 'سمنة', en: 'Obese' };
}

export interface MetricDeltas {
  weightDelta: number | null;
  bodyFatDelta: number | null;
  muscleDelta: number | null;
  waistDelta: number | null;
}

export function computeMetricDeltas(latest: BodyMetric | null, previous: BodyMetric | null): MetricDeltas {
  const diff = (a?: number | null, b?: number | null): number | null => {
    if (a === null || a === undefined || b === null || b === undefined) return null;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.round((a - b) * 10) / 10;
  };
  if (!latest || !previous) {
    return { weightDelta: null, bodyFatDelta: null, muscleDelta: null, waistDelta: null };
  }
  return {
    weightDelta: diff(latest.weight_kg, previous.weight_kg),
    bodyFatDelta: diff(latest.body_fat_pct, previous.body_fat_pct),
    muscleDelta: diff(latest.muscle_mass_kg, previous.muscle_mass_kg),
    waistDelta: diff(latest.waist_cm, previous.waist_cm),
  };
}

// ─── Advanced Attendance Analytics ────────────────────────────────────────────

export interface InactiveMemberRow {
  member: Member;
  lastVisitDate: string | null;
  daysAbsent: number | null;
}

export function findInactiveMembers(
  members: Member[],
  visits: Visit[],
  minDaysAbsent = 7,
  refDate = todayIsoDate()
): InactiveMemberRow[] {
  const lastVisitByMember = new Map<number, string>();
  for (const v of visits) {
    if (v.voided) continue;
    const prev = lastVisitByMember.get(v.member_id);
    if (!prev || v.checked_in_at > prev) {
      lastVisitByMember.set(v.member_id, v.checked_in_at);
    }
  }

  const out: InactiveMemberRow[] = [];
  for (const member of members) {
    if (member.archived || !member.active_sub) continue;
    const lastTs = lastVisitByMember.get(member.id) ?? null;
    if (!lastTs) {
      const daysSinceStart = diffDaysBetween(member.active_sub.starts_on, refDate);
      if (daysSinceStart >= minDaysAbsent) {
        out.push({ member, lastVisitDate: null, daysAbsent: daysSinceStart });
      }
      continue;
    }
    const days = diffDaysBetween(lastTs.slice(0, 10), refDate);
    if (days >= minDaysAbsent) {
      out.push({ member, lastVisitDate: lastTs.slice(0, 10), daysAbsent: days });
    }
  }

  return out.sort((a, b) => (b.daysAbsent ?? 0) - (a.daysAbsent ?? 0));
}

export function computePeakHours(visits: Visit[]): Array<{ hourLabel: string; count: number }> {
  const slots = [6, 8, 10, 12, 14, 16, 18, 20, 22];
  return slots.map((h) => {
    const count = visits.filter((v) => {
      if (v.voided) return false;
      const hr = Number(v.checked_in_at.slice(11, 13));
      return Number.isFinite(hr) && hr >= h && hr < h + 2;
    }).length;
    return { hourLabel: `${String(h).padStart(2, '0')}:00`, count };
  });
}

export function computeWeekdayAttendance(visits: Visit[]): Array<{ dayIndex: number; count: number }> {
  const counts = [0, 0, 0, 0, 0, 0, 0]; // 0 = Sun .. 6 = Sat
  for (const v of visits) {
    if (v.voided) continue;
    const ms = parseIsoDateMs(v.checked_in_at.slice(0, 10));
    if (!Number.isFinite(ms)) continue;
    const day = new Date(ms).getUTCDay();
    counts[day] += 1;
  }
  // Order starting Saturday (Algeria week: Sat=6, Sun=0, Mon=1, Tue=2, Wed=3, Thu=4, Fri=5)
  const order = [6, 0, 1, 2, 3, 4, 5];
  return order.map((dayIndex) => ({ dayIndex, count: counts[dayIndex] }));
}

// ─── Coach Commission Engine ──────────────────────────────────────────────────

export interface CoachCommissionSummary {
  coach_id: number;
  coach_name: string;
  classes_count: number;
  attended_count: number;
  class_revenue: number;
  earned_total: number;
  paid_total: number;
  balance_due: number;
}

export function computeCoachCommissionSummary(
  coach: Coach,
  classes: ClassSession[],
  payouts: CoachPayout[]
): CoachCommissionSummary {
  const coachClasses = classes.filter((c) => c.coach_id === coach.id && c.status !== 'cancelled');
  let attendedCount = 0;
  let classRevenue = 0;
  let earned = 0;

  for (const cls of coachClasses) {
    const attended = cls.enrollments.filter((e) => e.attended).length;
    attendedCount += attended;
    const sessionRev = attended * Math.max(0, cls.price_per_attendee);
    classRevenue += sessionRev;

    if (coach.commission_mode === 'fixed_session') {
      if (attended > 0 || cls.status === 'completed') {
        earned += Math.max(0, coach.commission_value);
      }
    } else if (coach.commission_mode === 'percent_session') {
      earned += Math.round((sessionRev * Math.max(0, Math.min(100, coach.commission_value))) / 100);
    } else {
      // percent_subscription fallback: percentage of generated class/referral revenue
      earned += Math.round((sessionRev * Math.max(0, Math.min(100, coach.commission_value))) / 100);
    }
  }

  // Add subscription referral amounts recorded directly on coach payouts? Wait: keep payouts strictly paid outflows
  const paidTotal = payouts
    .filter((p) => p.coach_id === coach.id)
    .reduce((sum, p) => sum + Math.max(0, p.amount), 0);

  return {
    coach_id: coach.id,
    coach_name: coach.full_name,
    classes_count: coachClasses.length,
    attended_count: attendedCount,
    class_revenue: classRevenue,
    earned_total: earned,
    paid_total: paidTotal,
    balance_due: Math.max(0, earned - paidTotal),
  };
}

// ─── Cash Shift & Z-Report Engine ─────────────────────────────────────────────

export interface ComputedShiftTotals {
  invoice_count: number;
  cash_sales: number;
  credit_sales: number;
  discounts_total: number;
  expenses_total: number;
  expected_cash: number;
}

export function computeShiftTotals(
  shift: Pick<CashShift, 'opened_at' | 'closed_at' | 'opening_float'>,
  invoices: Invoice[],
  expenses: GymExpense[]
): ComputedShiftTotals {
  const start = shift.opened_at.slice(0, 19);
  const end = shift.closed_at ? shift.closed_at.slice(0, 19) : '9999-12-31 23:59:59';
  const startDate = start.slice(0, 10);
  const endDate = end.slice(0, 10);

  const matchingInvoices = invoices.filter((inv) => {
    if (inv.status !== 'paid') return false;
    const ts = inv.created_at.slice(0, 19);
    return ts >= start && ts <= end;
  });

  const matchingExpenses = expenses.filter((ex) => {
    const d = ex.date.slice(0, 10);
    return d >= startDate && d <= endDate;
  });

  const cashSales = matchingInvoices.reduce((s, i) => s + Math.max(0, i.paid_amount), 0);
  const creditSales = matchingInvoices.reduce((s, i) => s + Math.max(0, i.credit_amount), 0);
  const discountsTotal = matchingInvoices.reduce((s, i) => s + Math.max(0, i.discount_amount), 0);
  const expensesTotal = matchingExpenses.reduce((s, e) => s + Math.max(0, e.amount), 0);
  const expectedCash = Math.round(shift.opening_float + cashSales - expensesTotal);

  return {
    invoice_count: matchingInvoices.length,
    cash_sales: Math.round(cashSales),
    credit_sales: Math.round(creditSales),
    discounts_total: Math.round(discountsTotal),
    expenses_total: Math.round(expensesTotal),
    expected_cash: expectedCash,
  };
}

export function computeShiftVariance(countedCash: number, expectedCash: number): {
  variance: number;
  state: 'balanced' | 'surplus' | 'shortage';
} {
  const variance = Math.round(countedCash - expectedCash);
  if (variance === 0) return { variance: 0, state: 'balanced' };
  return { variance, state: variance > 0 ? 'surplus' : 'shortage' };
}

export function buildShiftThermalHtml(
  shift: CashShift,
  gymName: string,
  paperWidthMm: 58 | 85 = 85
): string {
  const diffLabel =
    shift.variance === null
      ? 'مفتوحة'
      : shift.variance === 0
        ? 'مطابق'
        : shift.variance > 0
          ? `زيادة +${shift.variance.toLocaleString('en-US')} دج`
          : `عجز ${shift.variance.toLocaleString('en-US')} دج`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${paperWidthMm}mm auto; margin: 2mm; }
  body { font-family: system-ui, -apple-system, sans-serif; width: ${paperWidthMm - 6}mm; margin: 0 auto; font-size: 9.5pt; color: #111; line-height: 1.5; }
  h2 { margin: 0; font-size: 11.5pt; text-align: center; }
  .sub { text-align: center; font-size: 8.5pt; color: #444; }
  hr { border: 0; border-top: 1px dashed #222; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; font-variant-numeric: tabular-nums; }
  .bold { font-weight: 800; }
</style>
</head>
<body>
  <h2>${gymName}</h2>
  <div class="sub">تقرير إغلاق الصندوق (Z-Report)</div>
  <hr />
  <div class="row"><span>الموظف:</span><span class="bold">${shift.opened_by_name}</span></div>
  <div class="row"><span>وقت الفتح:</span><span dir="ltr">${shift.opened_at.slice(0, 16)}</span></div>
  <div class="row"><span>وقت الإغلاق:</span><span dir="ltr">${shift.closed_at ? shift.closed_at.slice(0, 16) : '—'}</span></div>
  <hr />
  <div class="row"><span>عهدة البداية:</span><span>${shift.opening_float.toLocaleString('en-US')} دج</span></div>
  <div class="row"><span>مبيعات الكاش (${shift.invoice_count}):</span><span>${shift.cash_sales.toLocaleString('en-US')} دج</span></div>
  <div class="row"><span>الديون المسجلة:</span><span>${shift.credit_sales.toLocaleString('en-US')} دج</span></div>
  <div class="row"><span>الخصومات:</span><span>${shift.discounts_total.toLocaleString('en-US')} دج</span></div>
  <div class="row"><span>المصاريف:</span><span>-${shift.expenses_total.toLocaleString('en-US')} دج</span></div>
  <hr />
  <div class="row bold"><span>المتوقع بالدرج:</span><span>${shift.expected_cash.toLocaleString('en-US')} دج</span></div>
  <div class="row bold"><span>المعدود فعلياً:</span><span>${(shift.counted_cash ?? 0).toLocaleString('en-US')} دج</span></div>
  <div class="row bold"><span>الفارق:</span><span>${diffLabel}</span></div>
  ${shift.notes ? `<hr /><div class="sub">${shift.notes}</div>` : ''}
</body>
</html>`;
}

// ─── Full Backup Validation Engine ────────────────────────────────────────────

export interface BackupSummary {
  exportedAt: string;
  version: number;
  membersCount: number;
  plansCount: number;
  productsCount: number;
  invoicesCount: number;
  visitsCount: number;
  expensesCount: number;
  coachesCount: number;
  classesCount: number;
  metricsCount: number;
  programsCount: number;
  freezesCount: number;
  transfersCount: number;
  shiftsCount: number;
}

export function validateBackupPayload(raw: unknown): {
  ok: boolean;
  error?: string;
  payload?: FullBackupPayload;
  summary?: BackupSummary;
} {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'ملف النسخة الاحتياطية ليس بصيغة JSON صالحة' };
  }
  const obj = raw as Record<string, unknown>;
  const webDb = obj.webDb as Record<string, unknown> | undefined;
  const hasLegacyFormat = Array.isArray(obj.members) && Array.isArray(obj.plans) && obj.settings;

  if (!webDb && !hasLegacyFormat) {
    return { ok: false, error: 'بنية الملف غير متوافقة مع OTTS Gym Pro' };
  }

  if (webDb) {
    if (!Array.isArray(webDb.users) || webDb.users.length === 0) {
      return { ok: false, error: 'الملف لا يحتوي على بيانات المستخدمين الأساسية' };
    }
    if (
      !Array.isArray(webDb.members) ||
      !Array.isArray(webDb.plans) ||
      !Array.isArray(webDb.products) ||
      !Array.isArray(webDb.invoices)
    ) {
      return { ok: false, error: 'جداول البيانات الأساسية ناقصة أو تالفة في الملف' };
    }
  }

  const ops = obj.ops as Record<string, unknown> | undefined;
  const expenses = Array.isArray(obj.expenses) ? obj.expenses : [];
  const membersArr = webDb ? (webDb.members as unknown[]) : (obj.members as unknown[]);
  const plansArr = webDb ? (webDb.plans as unknown[]) : (obj.plans as unknown[]);
  const productsArr = webDb ? (webDb.products as unknown[]) : (obj.products as unknown[]);
  const invoicesArr = webDb ? (webDb.invoices as unknown[]) : (obj.invoices as unknown[]);
  const visitsArr = webDb && Array.isArray(webDb.visits) ? webDb.visits : [];

  const summary: BackupSummary = {
    exportedAt: typeof obj.exported_at === 'string' ? obj.exported_at : '—',
    version: typeof obj.backup_version === 'number' ? obj.backup_version : 1,
    membersCount: membersArr.length,
    plansCount: plansArr.length,
    productsCount: productsArr.length,
    invoicesCount: invoicesArr.length,
    visitsCount: visitsArr.length,
    expensesCount: expenses.length,
    coachesCount: Array.isArray(ops?.coaches) ? ops.coaches.length : 0,
    classesCount: Array.isArray(ops?.classes) ? ops.classes.length : 0,
    metricsCount: Array.isArray(ops?.metrics) ? ops.metrics.length : 0,
    programsCount: Array.isArray(ops?.programs) ? ops.programs.length : 0,
    freezesCount: Array.isArray(ops?.freezes) ? ops.freezes.length : 0,
    transfersCount: Array.isArray(ops?.transfers) ? ops.transfers.length : 0,
    shiftsCount: Array.isArray(ops?.shifts) ? ops.shifts.length : 0,
  };

  return {
    ok: true,
    payload: obj as unknown as FullBackupPayload,
    summary,
  };
}
