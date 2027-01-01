import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Clock,
  PauseCircle,
  PlayCircle,
  UserMinus,
  X,
} from 'lucide-react';
import type { Member, SubscriptionFreeze, User, Visit } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { Segmented } from '../components/ui/corbel-primitives';
import {
  addDaysIso,
  computeFreezeExtensionDays,
  computePeakHours,
  computeWeekdayAttendance,
  findInactiveMembers,
  nowIsoDateTime,
  todayIsoDate,
  validateFreezeInput,
} from '../utils/gymOpsEngine';
import { genOpsId, loadGymOps, saveGymOps } from '../utils/gymOpsStore';

const WEEKDAY_AR: Record<number, string> = {
  6: 'السبت',
  0: 'الأحد',
  1: 'الإثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
};
const WEEKDAY_EN: Record<number, string> = {
  6: 'Sat',
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
};

export function SubscriptionsOpsPage({
  user,
  initialMemberId,
  onDataChanged,
  toast,
}: {
  user: User;
  initialMemberId?: number | null;
  onDataChanged: () => void;
  toast: (text: string) => void;
}) {
  const { isRtl } = useLocale();
  const isAdmin = user.role === 'admin';
  const [tab, setTab] = useState<'freeze' | 'attendance'>('freeze');
  const [ops, setOps] = useState(() => loadGymOps());
  const [members, setMembers] = useState<Member[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [absentDays, setAbsentDays] = useState<'7' | '14' | '30'>('7');

  const [freezeModal, setFreezeModal] = useState<{
    memberId: string;
    startDate: string;
    endDate: string;
    reason: string;
  } | null>(null);

  const [transferModal, setTransferModal] = useState<{
    fromMemberId: string;
    toMemberId: string;
    reason: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    const [mList, vList] = await Promise.all([
      window.api.members.list({ status: 'all' }).catch(() => []),
      window.api.checkin.listRecent(300).catch(() => []),
    ]);
    setMembers(mList);
    setVisits(vList);
  }, []);

  useEffect(() => {
    loadData();
    const onOps = () => setOps(loadGymOps());
    window.addEventListener('otts-ops-updated', onOps);
    return () => window.removeEventListener('otts-ops-updated', onOps);
  }, [loadData]);

  useEffect(() => {
    if (initialMemberId && members.some((m) => m.id === initialMemberId && m.active_sub)) {
      setFreezeModal({
        memberId: String(initialMemberId),
        startDate: todayIsoDate(),
        endDate: addDaysIso(todayIsoDate(), 6),
        reason: '',
      });
    }
  }, [initialMemberId, members]);

  const updateOps = (updater: (prev: typeof ops) => typeof ops) => {
    const next = updater(ops);
    saveGymOps(next);
    setOps(next);
  };

  const activeSubMembers = useMemo(() => members.filter((m) => Boolean(m.active_sub)), [members]);
  const activeFreezes = useMemo(() => ops.freezes.filter((f) => f.status === 'active'), [ops.freezes]);

  const inactiveList = useMemo(
    () => findInactiveMembers(members, visits, Number(absentDays), todayIsoDate()),
    [members, visits, absentDays]
  );

  const peakHours = useMemo(() => computePeakHours(visits), [visits]);
  const maxPeak = Math.max(1, ...peakHours.map((p) => p.count));

  const weekdays = useMemo(() => computeWeekdayAttendance(visits), [visits]);
  const maxDay = Math.max(1, ...weekdays.map((w) => w.count));

  const handleCreateFreeze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!freezeModal) return;
    const member = activeSubMembers.find((m) => String(m.id) === freezeModal.memberId);
    if (!member?.active_sub) {
      toast(isRtl ? 'اختر مشتركاً لديه اشتراك نشط' : 'Select a member with an active plan');
      return;
    }
    const check = validateFreezeInput(freezeModal.startDate, freezeModal.endDate);
    if (!check.ok) {
      toast(check.error || 'Invalid dates');
      return;
    }
    if (ops.freezes.some((f) => f.subscription_id === member.active_sub!.id && f.status === 'active')) {
      toast(isRtl ? 'هذا الاشتراك مجمّد مسبقاً' : 'Subscription already frozen');
      return;
    }

    const freeze: SubscriptionFreeze = {
      id: genOpsId('frz'),
      subscription_id: member.active_sub.id,
      member_id: member.id,
      member_name: member.full_name,
      plan_name: member.active_sub.plan_name,
      start_date: freezeModal.startDate,
      end_date: freezeModal.endDate,
      reason: freezeModal.reason.trim() || (isRtl ? 'طلب المشترك' : 'Member request'),
      status: 'active',
      days_extended: 0,
      created_by: user.name,
      created_at: nowIsoDateTime(),
    };
    updateOps((prev) => ({ ...prev, freezes: [freeze, ...prev.freezes] }));
    setFreezeModal(null);
    onDataChanged();
    toast(isRtl ? `تم تجميد اشتراك ${member.full_name} لمدة ${check.days} يوم` : 'Subscription frozen');
  };

  const handleResumeFreeze = async (freeze: SubscriptionFreeze) => {
    const today = todayIsoDate();
    const extDays = computeFreezeExtensionDays(freeze, today);
    const member = members.find((m) => m.id === freeze.member_id);
    if (extDays > 0 && member?.active_sub && window.api.subscriptions.extendEndDate) {
      const nextEnds = addDaysIso(member.active_sub.ends_on, extDays);
      await window.api.subscriptions.extendEndDate(freeze.subscription_id, nextEnds);
    }
    updateOps((prev) => ({
      ...prev,
      freezes: prev.freezes.map((f) =>
        f.id === freeze.id
          ? { ...f, status: 'resumed', days_extended: extDays, resumed_at: nowIsoDateTime() }
          : f
      ),
    }));
    await loadData();
    onDataChanged();
    toast(
      isRtl
        ? `تم استئناف الاشتراك وتمديده ${extDays} يوم تلقائياً`
        : `Resumed and extended by ${extDays} days`
    );
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModal) return;
    if (!isAdmin) {
      toast(isRtl ? 'تحويل الاشتراك متاح للمدير فقط' : 'Admin only');
      return;
    }
    const fromM = activeSubMembers.find((m) => String(m.id) === transferModal.fromMemberId);
    const toM = members.find((m) => String(m.id) === transferModal.toMemberId);
    if (!fromM?.active_sub || !toM) {
      toast(isRtl ? 'اختر المشترك المصدر والهدف' : 'Select both members');
      return;
    }
    if (fromM.id === toM.id) {
      toast(isRtl ? 'لا يمكن تحويل الاشتراك لنفس المشترك' : 'Choose a different member');
      return;
    }
    if (window.api.subscriptions.transfer) {
      await window.api.subscriptions.transfer(fromM.active_sub.id, toM.id);
    }
    updateOps((prev) => ({
      ...prev,
      transfers: [
        {
          id: genOpsId('trf'),
          subscription_id: fromM.active_sub!.id,
          plan_name: fromM.active_sub!.plan_name,
          from_member_id: fromM.id,
          from_member_name: fromM.full_name,
          to_member_id: toM.id,
          to_member_name: toM.full_name,
          reason: transferModal.reason.trim() || (isRtl ? 'طلب تحويل إداري' : 'Transfer request'),
          performed_by: user.name,
          transferred_at: nowIsoDateTime(),
        },
        ...prev.transfers,
      ],
    }));
    setTransferModal(null);
    await loadData();
    onDataChanged();
    toast(isRtl ? `تم تحويل الاشتراك من ${fromM.full_name} إلى ${toM.full_name}` : 'Subscription transferred');
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="cb-pane p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'اشتراكات مجمّدة حالياً' : 'Active Freezes'}</span>
            <PauseCircle className="h-4 w-4 text-[var(--cb-warn)]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--cb-warn)]">{activeFreezes.length}</div>
        </div>
        <div className="cb-pane p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'عمليات التحويل' : 'Transfers'}</span>
            <ArrowLeftRight className="h-4 w-4 text-[var(--cb-primary)]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">{ops.transfers.length}</div>
        </div>
        <div className="cb-pane p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'منقطعون (+7 أيام)' : 'Inactive (7d+)'}</span>
            <UserMinus className="h-4 w-4 text-[var(--cb-down)]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--cb-down)]">
            {findInactiveMembers(members, visits, 7, todayIsoDate()).length}
          </div>
        </div>
        <div className="cb-pane p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'إجمالي الزيارات المحللة' : 'Analyzed Visits'}</span>
            <Clock className="h-4 w-4 text-[var(--cb-up)]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">
            {visits.filter((v) => !v.voided).length}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="cb-pane flex flex-wrap items-center justify-between gap-3 p-3.5">
        <Segmented
          small
          label="Subs ops tab"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'freeze', label: isRtl ? 'التجميد والتحويل' : 'Freeze & Transfer' },
            { id: 'attendance', label: isRtl ? 'تحليل الحضور والمنقطعين' : 'Attendance Analytics' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={activeSubMembers.length === 0}
            onClick={() =>
              setFreezeModal({
                memberId: activeSubMembers[0] ? String(activeSubMembers[0].id) : '',
                startDate: todayIsoDate(),
                endDate: addDaysIso(todayIsoDate(), 6),
                reason: '',
              })
            }
            className="cb-btn cb-btn-sport h-9 px-4 text-xs"
          >
            <PauseCircle className="h-4 w-4" />
            {isRtl ? 'تجميد اشتراك' : 'Freeze Plan'}
          </button>
          {isAdmin && (
            <button
              type="button"
              disabled={activeSubMembers.length === 0 || members.length < 2}
              onClick={() =>
                setTransferModal({
                  fromMemberId: activeSubMembers[0] ? String(activeSubMembers[0].id) : '',
                  toMemberId: members.find((m) => m.id !== activeSubMembers[0]?.id)
                    ? String(members.find((m) => m.id !== activeSubMembers[0]?.id)!.id)
                    : '',
                  reason: '',
                })
              }
              className="cb-btn h-9 px-4 text-xs"
            >
              <ArrowLeftRight className="h-4 w-4" />
              {isRtl ? 'تحويل اشتراك' : 'Transfer Plan'}
            </button>
          )}
        </div>
      </div>

      {tab === 'freeze' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Freeze Records */}
          <section className="cb-pane overflow-hidden">
            <div className="border-b border-[var(--cb-line)] px-5 py-3.5">
              <h2 className="text-sm font-extrabold">{isRtl ? 'سجل التجميد' : 'Freeze History'}</h2>
            </div>
            <div className="divide-y divide-[var(--cb-line)]">
              {ops.freezes.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--cb-text)]">{f.member_name}</div>
                    <div className="cb-faint text-xs tabular-nums">
                      {f.plan_name} · <span dir="ltr">{f.start_date} → {f.end_date}</span>
                    </div>
                    <div className="cb-muted text-xs">{f.reason}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {f.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => handleResumeFreeze(f)}
                        className="cb-btn cb-btn-sport h-8 px-3 text-xs"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        {isRtl ? 'استئناف وتمديد' : 'Resume'}
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-[var(--cb-up)] tabular-nums">
                        {isRtl ? `مستأنف (+${f.days_extended} ي)` : `Resumed (+${f.days_extended}d)`}
                      </span>
                    )}
                  </div>
                </div>
              ))}
              {ops.freezes.length === 0 && (
                <div className="cb-muted px-5 py-10 text-center text-sm">
                  {isRtl ? 'لا توجد اشتراكات مجمّدة حالياً.' : 'No frozen subscriptions.'}
                </div>
              )}
            </div>
          </section>

          {/* Transfer Audit Trail */}
          <section className="cb-pane overflow-hidden">
            <div className="border-b border-[var(--cb-line)] px-5 py-3.5">
              <h2 className="text-sm font-extrabold">{isRtl ? 'سجل تحويل الاشتراكات' : 'Transfer Audit Log'}</h2>
            </div>
            <div className="divide-y divide-[var(--cb-line)]">
              {ops.transfers.map((tr) => (
                <div key={tr.id} className="px-5 py-3.5 text-sm">
                  <div className="font-bold text-[var(--cb-text)]">
                    {tr.from_member_name} ← {tr.to_member_name}
                  </div>
                  <div className="cb-faint text-xs tabular-nums">
                    {tr.plan_name} · {tr.performed_by} · <span dir="ltr">{tr.transferred_at.slice(0, 16)}</span>
                  </div>
                  <div className="cb-muted text-xs">{tr.reason}</div>
                </div>
              ))}
              {ops.transfers.length === 0 && (
                <div className="cb-muted px-5 py-10 text-center text-sm">
                  {isRtl ? 'لا توجد عمليات تحويل مسجلة بعد.' : 'No transfers recorded yet.'}
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Peak Hours Bar Chart */}
            <section className="cb-pane p-5">
              <div className="mb-4 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--cb-primary)]" />
                <h2 className="text-sm font-extrabold">{isRtl ? 'ساعات الذروة داخل القاعة' : 'Peak Hours'}</h2>
              </div>
              <div className="grid h-36 grid-cols-9 items-end gap-2">
                {peakHours.map((slot) => {
                  const pct = Math.max(slot.count > 0 ? 12 : 3, Math.round((slot.count / maxPeak) * 100));
                  return (
                    <div key={slot.hourLabel} className="flex h-full flex-col items-center justify-end gap-1.5">
                      <span className="text-[10px] font-bold tabular-nums cb-muted">{slot.count || ''}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[28px] rounded-t-md ${
                          slot.count > 0 ? 'bg-[var(--cb-primary)]' : 'bg-[var(--cb-well)]'
                        }`}
                      />
                      <span className="cb-faint font-mono text-[10px]" dir="ltr">
                        {slot.hourLabel.slice(0, 2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Weekday Attendance Distribution */}
            <section className="cb-pane p-5">
              <div className="mb-4 flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--cb-up)]" />
                <h2 className="text-sm font-extrabold">{isRtl ? 'كثافة الحضور حسب أيام الأسبوع' : 'Weekday Attendance'}</h2>
              </div>
              <div className="grid h-36 grid-cols-7 items-end gap-2">
                {weekdays.map((wd) => {
                  const pct = Math.max(wd.count > 0 ? 12 : 3, Math.round((wd.count / maxDay) * 100));
                  return (
                    <div key={wd.dayIndex} className="flex h-full flex-col items-center justify-end gap-1.5">
                      <span className="text-[10px] font-bold tabular-nums cb-muted">{wd.count || ''}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[34px] rounded-t-md ${
                          wd.count > 0 ? 'bg-[var(--cb-up)]' : 'bg-[var(--cb-well)]'
                        }`}
                      />
                      <span className="cb-faint text-[11px] font-semibold">
                        {isRtl ? WEEKDAY_AR[wd.dayIndex] : WEEKDAY_EN[wd.dayIndex]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Inactive Members List */}
          <section className="cb-pane overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cb-line)] px-5 py-3.5">
              <h2 className="text-sm font-extrabold">
                {isRtl ? 'المشتركون المنقطعون عن الحضور (للمتابعة)' : 'Inactive Members Follow-up'}
              </h2>
              <Segmented
                small
                label="Absent days"
                value={absentDays}
                onChange={setAbsentDays}
                items={[
                  { id: '7', label: isRtl ? '+7 أيام' : '7d+' },
                  { id: '14', label: isRtl ? '+14 يوم' : '14d+' },
                  { id: '30', label: isRtl ? '+30 يوم' : '30d+' },
                ]}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                  <tr>
                    <th className="px-4 py-3 text-start">{isRtl ? 'المشترك' : 'Member'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الهاتف' : 'Phone'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الاشتراك' : 'Plan'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'آخر زيارة' : 'Last Visit'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'مدة الانقطاع' : 'Days Absent'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cb-line)]">
                  {inactiveList.map((row) => (
                    <tr key={row.member.id} className="cb-row">
                      <td className="px-4 py-3 font-bold">{row.member.full_name}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums" dir="ltr">
                        {row.member.phone || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs cb-muted">{row.member.active_sub?.plan_name}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums" dir="ltr">
                        {row.lastVisitDate || (isRtl ? 'لم يحضر بعد' : 'Never')}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-[var(--cb-down)] tabular-nums">
                        {row.daysAbsent} {isRtl ? 'يوم' : 'days'}
                      </td>
                    </tr>
                  ))}
                  {inactiveList.length === 0 && (
                    <tr>
                      <td colSpan={5} className="cb-muted px-4 py-10 text-center text-sm">
                        {isRtl
                          ? 'ممتاز — لا يوجد مشتركون منقطعون بهذه المدة.'
                          : 'No inactive members for this threshold.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Freeze Modal */}
      {freezeModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleCreateFreeze} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'تجميد اشتراك مؤقت' : 'Freeze Subscription'}</h3>
              <button type="button" onClick={() => setFreezeModal(null)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'المشترك' : 'Member'}</label>
              <select
                value={freezeModal.memberId}
                onChange={(e) => setFreezeModal({ ...freezeModal, memberId: e.target.value })}
                className="cb-input text-xs"
              >
                {activeSubMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} — {m.active_sub?.plan_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'من تاريخ' : 'Start Date'}</label>
                <input
                  type="date"
                  dir="ltr"
                  value={freezeModal.startDate}
                  onChange={(e) => setFreezeModal({ ...freezeModal, startDate: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'إلى تاريخ' : 'End Date'}</label>
                <input
                  type="date"
                  dir="ltr"
                  value={freezeModal.endDate}
                  onChange={(e) => setFreezeModal({ ...freezeModal, endDate: e.target.value })}
                  className="cb-input"
                />
              </div>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'السبب' : 'Reason'}</label>
              <input
                type="text"
                value={freezeModal.reason}
                onChange={(e) => setFreezeModal({ ...freezeModal, reason: e.target.value })}
                placeholder={isRtl ? 'مثال: سفر، إصابة رياضية، امتحانات' : 'e.g. Travel or injury'}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFreezeModal(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تأكيد التجميد' : 'Confirm Freeze'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transfer Modal */}
      {transferModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleTransfer} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'تحويل اشتراك لمشترك آخر' : 'Transfer Subscription'}</h3>
              <button type="button" onClick={() => setTransferModal(null)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'من المشترك (الحالي)' : 'From Member'}</label>
              <select
                value={transferModal.fromMemberId}
                onChange={(e) => setTransferModal({ ...transferModal, fromMemberId: e.target.value })}
                className="cb-input text-xs"
              >
                {activeSubMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} — {m.active_sub?.plan_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'إلى المشترك (الجديد)' : 'To Member'}</label>
              <select
                value={transferModal.toMemberId}
                onChange={(e) => setTransferModal({ ...transferModal, toMemberId: e.target.value })}
                className="cb-input text-xs"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'سبب التحويل' : 'Reason'}</label>
              <input
                type="text"
                value={transferModal.reason}
                onChange={(e) => setTransferModal({ ...transferModal, reason: e.target.value })}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTransferModal(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تأكيد التحويل' : 'Confirm Transfer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
