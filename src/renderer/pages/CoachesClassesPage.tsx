import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
  Dumbbell,
} from 'lucide-react';
import type {
  ClassSession,
  ClassSessionStatus,
  Coach,
  CommissionMode,
  Member,
  User,
} from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { Segmented, Sheet } from '../components/ui/corbel-primitives';
import { computeCoachCommissionSummary, nowIsoDateTime, todayIsoDate } from '../utils/gymOpsEngine';
import { genOpsId, loadGymOps, saveGymOps } from '../utils/gymOpsStore';
import { formatDzd } from '../utils/format';

const CLASS_CATEGORIES: Array<{ id: ClassSession['category']; ar: string; en: string }> = [
  { id: 'bodybuilding', ar: 'كمال أجسام', en: 'Bodybuilding' },
  { id: 'cardio', ar: 'كارديو', en: 'Cardio' },
  { id: 'crossfit', ar: 'كروس فيت', en: 'CrossFit' },
  { id: 'fitness', ar: 'لياقة بدنية', en: 'Fitness' },
  { id: 'women', ar: 'حصة نسائية', en: 'Women Class' },
  { id: 'other', ar: 'أخرى', en: 'Other' },
];

export function CoachesClassesPage({
  user,
  toast,
}: {
  user: User;
  toast: (text: string) => void;
}) {
  const { isRtl } = useLocale();
  const isAdmin = user.role === 'admin';

  const [tab, setTab] = useState<'schedule' | 'coaches'>('schedule');
  const [ops, setOps] = useState(() => loadGymOps());
  const [members, setMembers] = useState<Member[]>([]);
  const [dateFilter, setDateFilter] = useState<'all' | 'today'>('all');

  const [coachModal, setCoachModal] = useState<{
    mode: 'create' | 'edit';
    id?: number;
    full_name: string;
    phone: string;
    specialty: string;
    commission_mode: CommissionMode;
    commission_value: number;
    active: boolean;
    notes: string;
  } | null>(null);

  const [classModal, setClassModal] = useState<{
    title: string;
    category: ClassSession['category'];
    coach_id: number;
    date: string;
    start_time: string;
    end_time: string;
    room: string;
    capacity: number;
    price_per_attendee: number;
  } | null>(null);

  const [activeClassId, setActiveClassId] = useState<string | null>(null);
  const [enrollMemberId, setEnrollMemberId] = useState<string>('');

  const reloadMembers = useCallback(async () => {
    const list = await window.api.members.list({ status: 'all' }).catch(() => []);
    setMembers(list);
  }, []);

  useEffect(() => {
    reloadMembers();
    const onOps = () => setOps(loadGymOps());
    window.addEventListener('otts-ops-updated', onOps);
    return () => window.removeEventListener('otts-ops-updated', onOps);
  }, [reloadMembers]);

  const updateOps = (updater: (prev: typeof ops) => typeof ops) => {
    const next = updater(ops);
    saveGymOps(next);
    setOps(next);
  };

  const today = todayIsoDate();

  const filteredClasses = useMemo(() => {
    return [...ops.classes]
      .filter((c) => (dateFilter === 'today' ? c.date === today : true))
      .sort((a, b) => b.date.localeCompare(a.date) || a.start_time.localeCompare(b.start_time));
  }, [ops.classes, dateFilter, today]);

  const activeClass = useMemo(
    () => ops.classes.find((c) => c.id === activeClassId) ?? null,
    [ops.classes, activeClassId]
  );

  const coachById = useMemo(() => {
    const m = new Map<number, Coach>();
    for (const c of ops.coaches) m.set(c.id, c);
    return m;
  }, [ops.coaches]);

  const kpis = useMemo(() => {
    const activeCoaches = ops.coaches.filter((c) => c.active).length;
    const todayClasses = ops.classes.filter((c) => c.date === today && c.status !== 'cancelled').length;
    const totalEnrollments = ops.classes
      .filter((c) => c.status !== 'cancelled')
      .reduce((s, c) => s + c.enrollments.length, 0);
    const totalAttended = ops.classes
      .filter((c) => c.status !== 'cancelled')
      .reduce((s, c) => s + c.enrollments.filter((e) => e.attended).length, 0);
    return { activeCoaches, todayClasses, totalEnrollments, totalAttended };
  }, [ops.coaches, ops.classes, today]);

  const handleSaveCoach = (e: React.FormEvent) => {
    e.preventDefault();
    if (!coachModal || !coachModal.full_name.trim()) return;
    if (coachModal.mode === 'create') {
      const nextId = ops.coaches.reduce((max, c) => Math.max(max, c.id), 0) + 1;
      const created: Coach = {
        id: nextId,
        full_name: coachModal.full_name.trim(),
        phone: coachModal.phone.trim(),
        specialty: coachModal.specialty.trim() || (isRtl ? 'لياقة وكمال أجسام' : 'Fitness'),
        commission_mode: coachModal.commission_mode,
        commission_value: Math.max(0, Number(coachModal.commission_value) || 0),
        active: coachModal.active,
        notes: coachModal.notes.trim() || undefined,
      };
      updateOps((prev) => ({ ...prev, coaches: [created, ...prev.coaches] }));
      toast(isRtl ? 'تمت إضافة المدرب بنجاح' : 'Coach added');
    } else if (coachModal.id) {
      updateOps((prev) => ({
        ...prev,
        coaches: prev.coaches.map((c) =>
          c.id === coachModal.id
            ? {
                ...c,
                full_name: coachModal.full_name.trim(),
                phone: coachModal.phone.trim(),
                specialty: coachModal.specialty.trim(),
                commission_mode: coachModal.commission_mode,
                commission_value: Math.max(0, Number(coachModal.commission_value) || 0),
                active: coachModal.active,
                notes: coachModal.notes.trim() || undefined,
              }
            : c
        ),
      }));
      toast(isRtl ? 'تم تحديث بيانات المدرب' : 'Coach updated');
    }
    setCoachModal(null);
  };

  const handleSaveClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!classModal || !classModal.title.trim()) return;
    if (!classModal.coach_id) {
      toast(isRtl ? 'أضف مدرباً أولاً ثم اختره للحصة' : 'Add a coach first');
      return;
    }
    const created: ClassSession = {
      id: genOpsId('cls'),
      title: classModal.title.trim(),
      category: classModal.category,
      coach_id: classModal.coach_id,
      date: classModal.date,
      start_time: classModal.start_time,
      end_time: classModal.end_time,
      room: classModal.room.trim() || (isRtl ? 'القاعة الرئيسية' : 'Main Room'),
      capacity: Math.max(1, Math.round(classModal.capacity || 12)),
      price_per_attendee: Math.max(0, Math.round(classModal.price_per_attendee || 0)),
      status: 'scheduled',
      enrollments: [],
    };
    updateOps((prev) => ({ ...prev, classes: [created, ...prev.classes] }));
    setClassModal(null);
    toast(isRtl ? 'تمت جدولة الحصة بنجاح' : 'Class scheduled');
  };

  const handleEnrollMember = () => {
    if (!activeClass || !enrollMemberId) return;
    const member = members.find((m) => String(m.id) === enrollMemberId);
    if (!member) return;
    if (activeClass.enrollments.some((e) => e.member_id === member.id)) {
      toast(isRtl ? 'هذا المشترك مسجل مسبقاً في الحصة' : 'Member already enrolled');
      return;
    }
    if (activeClass.enrollments.length >= activeClass.capacity) {
      toast(isRtl ? 'الحصة ممتلئة بالكامل' : 'Class is at full capacity');
      return;
    }
    updateOps((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === activeClass.id
          ? {
              ...c,
              enrollments: [
                ...c.enrollments,
                {
                  member_id: member.id,
                  member_name: member.full_name,
                  attended: false,
                  enrolled_at: nowIsoDateTime(),
                },
              ],
            }
          : c
      ),
    }));
    setEnrollMemberId('');
    toast(isRtl ? `تم تسجيل ${member.full_name} في الحصة` : `${member.full_name} enrolled`);
  };

  const handleToggleAttended = (classId: string, memberId: number) => {
    updateOps((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === classId
          ? {
              ...c,
              enrollments: c.enrollments.map((e) =>
                e.member_id === memberId ? { ...e, attended: !e.attended } : e
              ),
            }
          : c
      ),
    }));
  };

  const handleRemoveEnrollment = (classId: string, memberId: number) => {
    updateOps((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === classId
          ? { ...c, enrollments: c.enrollments.filter((e) => e.member_id !== memberId) }
          : c
      ),
    }));
  };

  const handleSetClassStatus = (classId: string, status: ClassSessionStatus) => {
    updateOps((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === classId ? { ...c, status } : c)),
    }));
    toast(isRtl ? 'تم تحديث حالة الحصة' : 'Class status updated');
  };

  const openNewClassModal = () => {
    if (ops.coaches.length === 0) {
      setTab('coaches');
      setCoachModal({
        mode: 'create',
        full_name: '',
        phone: '',
        specialty: isRtl ? 'كمال أجسام' : 'Bodybuilding',
        commission_mode: 'percent_session',
        commission_value: 30,
        active: true,
        notes: '',
      });
      toast(isRtl ? 'أضف مدرباً أولاً قبل جدولة الحصص' : 'Add a coach before scheduling classes');
      return;
    }
    setClassModal({
      title: '',
      category: 'bodybuilding',
      coach_id: ops.coaches.find((c) => c.active)?.id ?? ops.coaches[0].id,
      date: today,
      start_time: '18:00',
      end_time: '19:00',
      room: isRtl ? 'القاعة الرئيسية' : 'Main Studio',
      capacity: 15,
      price_per_attendee: 0,
    });
  };

  return (
    <div className="space-y-4">
      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'المدربون النشطون' : 'Active Coaches'}</span>
            <Dumbbell className="h-4 w-4 text-[var(--cb-primary)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-text)]">{kpis.activeCoaches}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'حصص اليوم' : 'Classes Today'}</span>
            <CalendarClock className="h-4 w-4 text-[var(--cb-primary)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-text)]">{kpis.todayClasses}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'إجمالي الحجوزات' : 'Enrollments'}</span>
            <Users className="h-4 w-4 text-[var(--cb-warn)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-text)]">{kpis.totalEnrollments}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'الحضور الفعلي المسجل' : 'Attended'}</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--cb-up)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-up)]">{kpis.totalAttended}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="cb-pane flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            small
            label="Coaches tab"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'schedule', label: isRtl ? 'الجدول والحصص' : 'Class Schedule' },
              { id: 'coaches', label: `${isRtl ? 'المدربون' : 'Coaches'} (${ops.coaches.length})` },
            ]}
          />
          {tab === 'schedule' && (
            <Segmented
              small
              label="Schedule filter"
              value={dateFilter}
              onChange={setDateFilter}
              items={[
                { id: 'all', label: isRtl ? 'كل الحصص' : 'All' },
                { id: 'today', label: isRtl ? 'اليوم فقط' : 'Today' },
              ]}
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'schedule' ? (
            <button type="button" onClick={openNewClassModal} className="cb-btn cb-btn-sport h-9 px-4 text-xs">
              <Plus className="h-4 w-4" />
              {isRtl ? 'جدولة حصة جديدة' : 'New Class'}
            </button>
          ) : (
            isAdmin && (
              <button
                type="button"
                onClick={() =>
                  setCoachModal({
                    mode: 'create',
                    full_name: '',
                    phone: '',
                    specialty: isRtl ? 'كمال أجسام' : 'Bodybuilding',
                    commission_mode: 'percent_session',
                    commission_value: 30,
                    active: true,
                    notes: '',
                  })
                }
                className="cb-btn cb-btn-sport h-9 px-4 text-xs"
              >
                <UserPlus className="h-4 w-4" />
                {isRtl ? 'إضافة مدرب' : 'Add Coach'}
              </button>
            )
          )}
        </div>
      </div>

      {/* SCHEDULE TABLE */}
      {tab === 'schedule' && (
        <div className="cb-pane overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                <tr>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الحصة' : 'Class'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'المدرب' : 'Coach'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'التاريخ والوقت' : 'Date & Time'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'السعة' : 'Capacity'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الرسم' : 'Fee'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الحالة' : 'Status'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'إدارة' : 'Manage'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-line)]">
                {filteredClasses.map((cls) => {
                  const coach = coachById.get(cls.coach_id);
                  const cat = CLASS_CATEGORIES.find((x) => x.id === cls.category);
                  const attended = cls.enrollments.filter((e) => e.attended).length;
                  const statusColor =
                    cls.status === 'completed'
                      ? 'text-[var(--cb-up)]'
                      : cls.status === 'cancelled'
                        ? 'text-[var(--cb-down)]'
                        : 'text-[var(--cb-primary)]';
                  const statusText =
                    cls.status === 'completed'
                      ? isRtl
                        ? 'مكتملة'
                        : 'Completed'
                      : cls.status === 'cancelled'
                        ? isRtl
                          ? 'ملغاة'
                          : 'Cancelled'
                        : isRtl
                          ? 'مجدولة'
                          : 'Scheduled';
                  return (
                    <tr key={cls.id} className="cb-row">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[var(--cb-text)]">{cls.title}</div>
                        <div className="cb-faint text-xs">
                          {isRtl ? cat?.ar : cat?.en} · {cls.room}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold">{coach?.full_name || '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums" dir="ltr">
                        {cls.date} · {cls.start_time}–{cls.end_time}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold tabular-nums">
                        <span dir="ltr">
                          {cls.enrollments.length} / {cls.capacity}
                        </span>
                        <span className="cb-faint block font-normal">
                          {isRtl ? `حضر: ${attended}` : `Attended: ${attended}`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold tabular-nums">
                        {cls.price_per_attendee > 0 ? formatDzd(cls.price_per_attendee) : isRtl ? 'ضمن الاشتراك' : 'Included'}
                      </td>
                      <td className={`px-4 py-3 text-xs font-bold ${statusColor}`}>{statusText}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveClassId(cls.id)}
                            className="cb-btn h-8 px-3 text-xs"
                          >
                            {isRtl ? 'الحضور والتسجيل' : 'Attendance'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredClasses.length === 0 && (
                  <tr>
                    <td colSpan={7} className="cb-muted px-4 py-12 text-center text-sm">
                      <div>
                        {isRtl
                          ? 'لا توجد حصص مجدولة بعد. أضف أول حصة جماعية أو تدريبية.'
                          : 'No classes scheduled yet.'}
                      </div>
                      <button
                        type="button"
                        onClick={openNewClassModal}
                        className="cb-btn cb-btn-sport cb-btn-sm mt-3"
                      >
                        <Plus className="h-4 w-4" />
                        {isRtl ? 'جدولة أول حصة' : 'Schedule First Class'}
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COACHES TABLE */}
      {tab === 'coaches' && (
        <div className="cb-pane overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                <tr>
                  <th className="px-4 py-3 text-start">{isRtl ? 'المدرب' : 'Coach'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'التخصص' : 'Specialty'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'نظام العمولة' : 'Commission Rule'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الحصص / الحضور' : 'Classes / Attended'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'المستحق غير المصروف' : 'Due Balance'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-line)]">
                {ops.coaches.map((coach) => {
                  const summary = computeCoachCommissionSummary(coach, ops.classes, ops.payouts);
                  const ruleText =
                    coach.commission_mode === 'fixed_session'
                      ? `${formatDzd(coach.commission_value)} / ${isRtl ? 'حصة' : 'session'}`
                      : `${coach.commission_value}% ${isRtl ? 'من الحصة' : 'of session'}`;
                  return (
                    <tr key={coach.id} className="cb-row">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[var(--cb-text)]">{coach.full_name}</div>
                        <div className="cb-faint text-xs tabular-nums" dir="ltr">
                          {coach.phone || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs cb-muted">{coach.specialty}</td>
                      <td className="px-4 py-3 text-xs font-bold tabular-nums">{ruleText}</td>
                      <td className="px-4 py-3 text-xs font-bold tabular-nums" dir="ltr">
                        {summary.classes_count} · {summary.attended_count}
                      </td>
                      <td className="px-4 py-3 text-sm font-extrabold text-[var(--cb-primary)] tabular-nums">
                        {formatDzd(summary.balance_due)}
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              setCoachModal({
                                mode: 'edit',
                                id: coach.id,
                                full_name: coach.full_name,
                                phone: coach.phone,
                                specialty: coach.specialty,
                                commission_mode: coach.commission_mode,
                                commission_value: coach.commission_value,
                                active: coach.active,
                                notes: coach.notes || '',
                              })
                            }
                            className="cb-btn h-8 px-3 text-xs"
                          >
                            {isRtl ? 'تعديل' : 'Edit'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {ops.coaches.length === 0 && (
                  <tr>
                    <td colSpan={6} className="cb-muted px-4 py-12 text-center text-sm">
                      <div>{isRtl ? 'لا يوجد مدربون مسجلون حالياً.' : 'No coaches yet.'}</div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setCoachModal({
                              mode: 'create',
                              full_name: '',
                              phone: '',
                              specialty: isRtl ? 'كمال أجسام' : 'Bodybuilding',
                              commission_mode: 'percent_session',
                              commission_value: 30,
                              active: true,
                              notes: '',
                            })
                          }
                          className="cb-btn cb-btn-sport cb-btn-sm mt-3"
                        >
                          <UserPlus className="h-4 w-4" />
                          {isRtl ? 'إضافة أول مدرب' : 'Add First Coach'}
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Attendance & Enrollment Sheet */}
      <Sheet
        open={Boolean(activeClass)}
        onClose={() => setActiveClassId(null)}
        title={activeClass?.title ?? ''}
        footer={
          activeClass && (
            <>
              {activeClass.status === 'scheduled' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSetClassStatus(activeClass.id, 'cancelled')}
                    className="cb-btn cb-btn-sm text-[var(--cb-down)]"
                  >
                    {isRtl ? 'إلغاء الحصة' : 'Cancel Class'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetClassStatus(activeClass.id, 'completed')}
                    className="cb-btn cb-btn-sport cb-btn-sm"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isRtl ? 'إنهاء واحتساب العمولة' : 'Mark Completed'}
                  </button>
                </>
              )}
            </>
          )
        }
      >
        {activeClass && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="cb-well rounded-xl p-3">
                <div className="cb-faint font-semibold">{isRtl ? 'المدرب' : 'Coach'}</div>
                <div className="mt-0.5 font-bold">{coachById.get(activeClass.coach_id)?.full_name || '—'}</div>
              </div>
              <div className="cb-well rounded-xl p-3">
                <div className="cb-faint font-semibold">{isRtl ? 'الامتلاء' : 'Occupancy'}</div>
                <div className="mt-0.5 font-bold tabular-nums" dir="ltr">
                  {activeClass.enrollments.length} / {activeClass.capacity}
                </div>
              </div>
            </div>

            {activeClass.status === 'scheduled' && (
              <div className="flex gap-2">
                <select
                  value={enrollMemberId}
                  onChange={(e) => setEnrollMemberId(e.target.value)}
                  className="cb-input flex-1 text-xs"
                >
                  <option value="">{isRtl ? 'اختر مشتركاً لتسجيله في الحصة...' : 'Select a member...'}</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.code})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleEnrollMember}
                  disabled={!enrollMemberId}
                  className="cb-btn cb-btn-sport h-9 px-3.5 text-xs"
                >
                  {isRtl ? 'تسجيل' : 'Enroll'}
                </button>
              </div>
            )}

            <div className="divide-y divide-[var(--cb-line)] rounded-xl border border-[var(--cb-line)]">
              {activeClass.enrollments.map((en) => (
                <div key={en.member_id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{en.member_name}</div>
                    <div className="cb-faint text-xs tabular-nums" dir="ltr">
                      {en.enrolled_at.slice(11, 16)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleAttended(activeClass.id, en.member_id)}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
                        en.attended
                          ? 'border-[var(--cb-up)]/40 bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                          : 'border-[var(--cb-line-2)] cb-muted hover:text-[var(--cb-text)]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {en.attended ? (isRtl ? 'حاضر' : 'Attended') : isRtl ? 'تأكيد حضور' : 'Mark Present'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${en.member_name}`}
                      onClick={() => handleRemoveEnrollment(activeClass.id, en.member_id)}
                      className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {activeClass.enrollments.length === 0 && (
                <div className="cb-muted p-6 text-center text-xs">
                  {isRtl ? 'لا يوجد مسجلون في هذه الحصة بعد.' : 'No members enrolled yet.'}
                </div>
              )}
            </div>
          </div>
        )}
      </Sheet>

      {/* Coach Add/Edit Modal */}
      {coachModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleSaveCoach} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {coachModal.mode === 'create'
                  ? isRtl
                    ? 'إضافة مدرب جديد'
                    : 'Add Coach'
                  : isRtl
                    ? 'تعديل بيانات المدرب'
                    : 'Edit Coach'}
              </h3>
              <button type="button" onClick={() => setCoachModal(null)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الاسم الكامل *' : 'Full Name *'}</label>
              <input
                type="text"
                required
                value={coachModal.full_name}
                onChange={(e) => setCoachModal({ ...coachModal, full_name: e.target.value })}
                className="cb-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الهاتف' : 'Phone'}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={coachModal.phone}
                  onChange={(e) => setCoachModal({ ...coachModal, phone: e.target.value })}
                  className="cb-input text-start"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'التخصص' : 'Specialty'}</label>
                <input
                  type="text"
                  value={coachModal.specialty}
                  onChange={(e) => setCoachModal({ ...coachModal, specialty: e.target.value })}
                  className="cb-input"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'طريقة العمولة' : 'Commission Mode'}</label>
                <select
                  value={coachModal.commission_mode}
                  onChange={(e) =>
                    setCoachModal({ ...coachModal, commission_mode: e.target.value as CommissionMode })
                  }
                  className="cb-input text-xs"
                >
                  <option value="percent_session">{isRtl ? 'نسبة % من الحصة' : '% per class revenue'}</option>
                  <option value="fixed_session">{isRtl ? 'مبلغ ثابت للحصة (دج)' : 'Fixed DZD per class'}</option>
                  <option value="percent_subscription">{isRtl ? 'نسبة % من الإحالات' : '% referrals'}</option>
                </select>
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {coachModal.commission_mode === 'fixed_session'
                    ? isRtl
                      ? 'المبلغ (دج)'
                      : 'Amount (DZD)'
                    : isRtl
                      ? 'النسبة (%)'
                      : 'Percent (%)'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={0}
                  max={coachModal.commission_mode === 'fixed_session' ? 100000 : 100}
                  value={coachModal.commission_value}
                  onChange={(e) => setCoachModal({ ...coachModal, commission_value: Number(e.target.value) })}
                  className="cb-input"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCoachModal(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ المدرب' : 'Save Coach'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Class Modal */}
      {classModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleSaveClass} className="cb-float w-full max-w-lg space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'جدولة حصة تدريبية' : 'Schedule Class'}</h3>
              <button type="button" onClick={() => setClassModal(null)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'عنوان الحصة *' : 'Class Title *'}</label>
                <input
                  type="text"
                  required
                  value={classModal.title}
                  onChange={(e) => setClassModal({ ...classModal, title: e.target.value })}
                  placeholder={isRtl ? 'مثال: كروس فيت مسائي' : 'e.g. Evening CrossFit'}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'النوع' : 'Category'}</label>
                <select
                  value={classModal.category}
                  onChange={(e) => setClassModal({ ...classModal, category: e.target.value as ClassSession['category'] })}
                  className="cb-input text-xs"
                >
                  {CLASS_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isRtl ? c.ar : c.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'المدرب' : 'Coach'}</label>
                <select
                  value={classModal.coach_id}
                  onChange={(e) => setClassModal({ ...classModal, coach_id: Number(e.target.value) })}
                  className="cb-input text-xs"
                >
                  {ops.coaches.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'التاريخ' : 'Date'}</label>
                <input
                  type="date"
                  dir="ltr"
                  value={classModal.date}
                  onChange={(e) => setClassModal({ ...classModal, date: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'القاعة' : 'Room'}</label>
                <input
                  type="text"
                  value={classModal.room}
                  onChange={(e) => setClassModal({ ...classModal, room: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'من الساعة' : 'Start'}</label>
                <input
                  type="time"
                  dir="ltr"
                  value={classModal.start_time}
                  onChange={(e) => setClassModal({ ...classModal, start_time: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'إلى الساعة' : 'End'}</label>
                <input
                  type="time"
                  dir="ltr"
                  value={classModal.end_time}
                  onChange={(e) => setClassModal({ ...classModal, end_time: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'السعة القصوى' : 'Capacity'}</label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  value={classModal.capacity}
                  onChange={(e) => setClassModal({ ...classModal, capacity: Number(e.target.value) })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'رسم المشترك (0 = ضمن الاشتراك)' : 'Fee per attendee (DZD)'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={0}
                  value={classModal.price_per_attendee}
                  onChange={(e) => setClassModal({ ...classModal, price_per_attendee: Number(e.target.value) })}
                  className="cb-input"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setClassModal(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ الحصة' : 'Save Class'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
