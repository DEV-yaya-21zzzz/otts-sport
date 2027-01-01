import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ClipboardList,
  Plus,
  Printer,
  Scale,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { AppSettings, BodyMetric, Member, WorkoutProgram } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { Segmented } from '../components/ui/corbel-primitives';
import {
  classifyBmi,
  computeBmi,
  computeMetricDeltas,
  todayIsoDate,
} from '../utils/gymOpsEngine';
import { genOpsId, loadGymOps, saveGymOps } from '../utils/gymOpsStore';

const GOAL_LABELS: Record<WorkoutProgram['goal'], { ar: string; en: string }> = {
  hypertrophy: { ar: 'تضخيم عضلي', en: 'Hypertrophy' },
  fat_loss: { ar: 'تنشيف وحرق دهون', en: 'Fat Loss' },
  strength: { ar: 'قوة بدنية', en: 'Strength' },
  beginner: { ar: 'لياقة مبتدئين', en: 'Beginner Fitness' },
};

export function MetricsProgramsPage({
  settings,
  initialMemberId,
  toast,
}: {
  settings: AppSettings;
  initialMemberId?: number | null;
  toast: (text: string) => void;
}) {
  const { isRtl } = useLocale();
  const [tab, setTab] = useState<'metrics' | 'programs'>('metrics');
  const [ops, setOps] = useState(() => loadGymOps());
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(initialMemberId ?? null);

  const [metricModal, setMetricModal] = useState(false);
  const [mForm, setMForm] = useState({
    recorded_on: todayIsoDate(),
    weight_kg: '',
    height_cm: '175',
    body_fat_pct: '',
    muscle_mass_kg: '',
    chest_cm: '',
    waist_cm: '',
    arm_cm: '',
    thigh_cm: '',
    notes: '',
  });

  const [assignModal, setAssignModal] = useState<WorkoutProgram | null>(null);
  const [assignNotes, setAssignNotes] = useState('');

  const [progModal, setProgModal] = useState(false);
  const [pForm, setPForm] = useState({
    name: '',
    goal: 'hypertrophy' as WorkoutProgram['goal'],
    level: 'intermediate' as WorkoutProgram['level'],
    description: '',
    dayLabel: 'اليوم 1 — جسم كامل',
    exerciseLines: 'ضغط بار مستوي | 4 | 8-10 | 90\nسكوات | 4 | 8-10 | 120\nتجديف بار | 3 | 10-12 | 75',
  });

  const loadMembers = useCallback(async () => {
    const list = await window.api.members.list({ status: 'all' }).catch(() => []);
    setMembers(list);
    setSelectedMemberId((curr) => {
      if (initialMemberId && list.some((m) => m.id === initialMemberId)) return initialMemberId;
      if (curr && list.some((m) => m.id === curr)) return curr;
      return list[0]?.id ?? null;
    });
  }, [initialMemberId]);

  useEffect(() => {
    loadMembers();
    const onOps = () => setOps(loadGymOps());
    window.addEventListener('otts-ops-updated', onOps);
    return () => window.removeEventListener('otts-ops-updated', onOps);
  }, [loadMembers]);

  const updateOps = (updater: (prev: typeof ops) => typeof ops) => {
    const next = updater(ops);
    saveGymOps(next);
    setOps(next);
  };

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? null,
    [members, selectedMemberId]
  );

  const memberMetrics = useMemo(() => {
    if (!selectedMemberId) return [];
    return ops.metrics
      .filter((m) => m.member_id === selectedMemberId)
      .sort((a, b) => b.recorded_on.localeCompare(a.recorded_on) || b.id.localeCompare(a.id));
  }, [ops.metrics, selectedMemberId]);

  const latestMetric = memberMetrics[0] ?? null;
  const previousMetric = memberMetrics[1] ?? null;
  const latestBmi = latestMetric ? computeBmi(latestMetric.weight_kg, latestMetric.height_cm) : null;
  const bmiInfo = classifyBmi(latestBmi);
  const deltas = computeMetricDeltas(latestMetric, previousMetric);

  const memberAssignments = useMemo(() => {
    if (!selectedMemberId) return [];
    return ops.assignments
      .filter((a) => a.member_id === selectedMemberId)
      .sort((a, b) => b.assigned_on.localeCompare(a.assigned_on));
  }, [ops.assignments, selectedMemberId]);

  const trendChart = useMemo(() => {
    const pts = [...memberMetrics].reverse().slice(-10);
    const W = 720;
    const H = 180;
    const padX = 32;
    const padY = 20;
    if (pts.length === 0) return { W, H, pts: [], line: '' };
    const weights = pts.map((p) => p.weight_kg);
    const minW = Math.floor(Math.min(...weights) - 2);
    const maxW = Math.ceil(Math.max(...weights) + 2);
    const range = Math.max(1, maxW - minW);
    const mapped = pts.map((p, idx) => {
      const x = pts.length > 1 ? padX + (idx / (pts.length - 1)) * (W - padX * 2) : W / 2;
      const y = padY + (1 - (p.weight_kg - minW) / range) * (H - padY * 2);
      return { x, y, label: p.recorded_on.slice(5), weight: p.weight_kg };
    });
    const line = mapped.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    return { W, H, pts: mapped, line };
  }, [memberMetrics]);

  const handleSaveMetric = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) return;
    const w = Number(mForm.weight_kg);
    const h = Number(mForm.height_cm);
    if (!w || w <= 0 || !h || h <= 0) {
      toast(isRtl ? 'أدخل وزناً وطولاً صحيحين' : 'Enter valid weight and height');
      return;
    }
    const entry: BodyMetric = {
      id: genOpsId('met'),
      member_id: selectedMemberId,
      recorded_on: mForm.recorded_on,
      weight_kg: Math.round(w * 10) / 10,
      height_cm: Math.round(h * 10) / 10,
      body_fat_pct: mForm.body_fat_pct ? Number(mForm.body_fat_pct) : null,
      muscle_mass_kg: mForm.muscle_mass_kg ? Number(mForm.muscle_mass_kg) : null,
      chest_cm: mForm.chest_cm ? Number(mForm.chest_cm) : null,
      waist_cm: mForm.waist_cm ? Number(mForm.waist_cm) : null,
      arm_cm: mForm.arm_cm ? Number(mForm.arm_cm) : null,
      thigh_cm: mForm.thigh_cm ? Number(mForm.thigh_cm) : null,
      notes: mForm.notes.trim() || undefined,
    };
    updateOps((prev) => ({ ...prev, metrics: [entry, ...prev.metrics] }));
    setMetricModal(false);
    setMForm((prev) => ({
      ...prev,
      weight_kg: '',
      body_fat_pct: '',
      muscle_mass_kg: '',
      chest_cm: '',
      waist_cm: '',
      arm_cm: '',
      thigh_cm: '',
      notes: '',
    }));
    toast(isRtl ? 'تم حفظ قياس الجسم وحساب BMI' : 'Body metric saved');
  };

  const handleCreateProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pForm.name.trim()) return;
    const exercises = pForm.exerciseLines
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, sets, reps, rest] = line.split('|').map((s) => s.trim());
        return {
          name: name || line,
          sets: Math.max(1, Number(sets) || 3),
          reps: reps || '10-12',
          rest_sec: Math.max(0, Number(rest) || 60),
        };
      });
    const program: WorkoutProgram = {
      id: genOpsId('prg'),
      name: pForm.name.trim(),
      goal: pForm.goal,
      level: pForm.level,
      description: pForm.description.trim() || (isRtl ? 'خطة تدريبية مخصصة' : 'Custom workout plan'),
      days: [{ day_label: pForm.dayLabel.trim() || 'اليوم 1', exercises }],
    };
    updateOps((prev) => ({ ...prev, programs: [program, ...prev.programs] }));
    setProgModal(false);
    setPForm({
      name: '',
      goal: 'hypertrophy',
      level: 'intermediate',
      description: '',
      dayLabel: 'اليوم 1 — جسم كامل',
      exerciseLines: 'ضغط بار مستوي | 4 | 8-10 | 90\nسكوات | 4 | 8-10 | 120',
    });
    toast(isRtl ? 'تم إنشاء البرنامج التدريبي' : 'Workout program created');
  };

  const handleAssignProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal || !selectedMember) return;
    updateOps((prev) => ({
      ...prev,
      assignments: [
        {
          id: genOpsId('asg'),
          member_id: selectedMember.id,
          program_id: assignModal.id,
          program_name: assignModal.name,
          assigned_on: todayIsoDate(),
          notes: assignNotes.trim() || undefined,
        },
        ...prev.assignments,
      ],
    }));
    setAssignModal(null);
    setAssignNotes('');
    toast(isRtl ? `تم إسناد البرنامج إلى ${selectedMember.full_name}` : 'Program assigned');
  };

  const handlePrintProgram = (program: WorkoutProgram) => {
    const memberHeader = selectedMember ? `<div><strong>المشترك:</strong> ${selectedMember.full_name}</div>` : '';
    const daysHtml = program.days
      .map(
        (d) => `<h3>${d.day_label}</h3><table><thead><tr><th>التمرين</th><th>المجموعات</th><th>التكرارات</th><th>الراحة</th></tr></thead><tbody>${d.exercises
          .map(
            (ex) =>
              `<tr><td>${ex.name}</td><td>${ex.sets}</td><td>${ex.reps}</td><td>${ex.rest_sec} ث</td></tr>`
          )
          .join('')}</tbody></table>`
      )
      .join('');
    const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}h1{margin:0 0 4px;font-size:20px}h3{margin:18px 0 6px;font-size:15px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #d4d4d8;padding:8px;text-align:right}th{background:#f4f4f5}</style></head><body><h1>${settings.gym_name} — ${program.name}</h1><p>${program.description}</p>${memberHeader}${daysHtml}</body></html>`;
    window.api.print.printHtml(html, 210);
  };

  const fmtDelta = (val: number | null, unit: string) => {
    if (val === null) return isRtl ? 'أول قياس' : 'Baseline';
    const sign = val > 0 ? '+' : '';
    return `${sign}${val} ${unit}`;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: Tabs + Member Selector */}
      <div className="cb-pane flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            small
            label="Metrics tab"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'metrics', label: isRtl ? 'قياسات الجسم والتطور' : 'Body Metrics' },
              { id: 'programs', label: isRtl ? 'البرامج التدريبية' : 'Workout Programs' },
            ]}
          />
          <select
            aria-label={isRtl ? 'اختر المشترك' : 'Select member'}
            value={selectedMemberId ?? ''}
            onChange={(e) => setSelectedMemberId(e.target.value ? Number(e.target.value) : null)}
            className="cb-input h-9 w-auto min-w-[200px] text-xs font-semibold"
          >
            {members.length === 0 && <option value="">{isRtl ? 'لا يوجد مشتركون بعد' : 'No members yet'}</option>}
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} · {m.code}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'metrics' ? (
            <button
              type="button"
              disabled={!selectedMember}
              onClick={() => setMetricModal(true)}
              className="cb-btn cb-btn-sport h-9 px-4 text-xs"
            >
              <Plus className="h-4 w-4" />
              {isRtl ? 'تسجيل قياس جديد' : 'Log Measurement'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setProgModal(true)}
              className="cb-btn cb-btn-sport h-9 px-4 text-xs"
            >
              <Plus className="h-4 w-4" />
              {isRtl ? 'برنامج تدريبي جديد' : 'New Program'}
            </button>
          )}
        </div>
      </div>

      {tab === 'metrics' && (
        <>
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="cb-pane p-4">
              <div className="flex items-center justify-between">
                <span className="cb-muted text-xs font-bold">{isRtl ? 'الوزن الحالي' : 'Weight'}</span>
                <Scale className="h-4 w-4 text-[var(--cb-primary)]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums">
                {latestMetric ? (
                  <span dir="ltr" className="inline-block">
                    {latestMetric.weight_kg} kg
                  </span>
                ) : (
                  '—'
                )}
              </div>
              <div className="cb-faint mt-1 text-xs tabular-nums">
                <span dir={deltas.weightDelta === null ? undefined : 'ltr'} className="inline-block">
                  {fmtDelta(deltas.weightDelta, 'kg')}
                </span>
              </div>
            </div>
            <div className="cb-pane p-4">
              <div className="flex items-center justify-between">
                <span className="cb-muted text-xs font-bold">{isRtl ? 'مؤشر الكتلة (BMI)' : 'BMI'}</span>
                <Activity className="h-4 w-4 text-[var(--cb-up)]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums">{latestBmi ?? '—'}</div>
              <div className="cb-faint mt-1 text-xs">{isRtl ? bmiInfo.ar : bmiInfo.en}</div>
            </div>
            <div className="cb-pane p-4">
              <div className="cb-muted text-xs font-bold">{isRtl ? 'نسبة الدهون' : 'Body Fat'}</div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums">
                {latestMetric?.body_fat_pct != null ? (
                  <span dir="ltr" className="inline-block">
                    {latestMetric.body_fat_pct}%
                  </span>
                ) : (
                  '—'
                )}
              </div>
              <div className="cb-faint mt-1 text-xs tabular-nums">
                <span dir={deltas.bodyFatDelta === null ? undefined : 'ltr'} className="inline-block">
                  {fmtDelta(deltas.bodyFatDelta, '%')}
                </span>
              </div>
            </div>
            <div className="cb-pane p-4">
              <div className="cb-muted text-xs font-bold">{isRtl ? 'الكتلة العضلية / الخصر' : 'Muscle / Waist'}</div>
              <div className="mt-2 text-2xl font-extrabold tabular-nums">
                {latestMetric?.muscle_mass_kg != null ? (
                  <span dir="ltr" className="inline-block">
                    {latestMetric.muscle_mass_kg} kg
                  </span>
                ) : (
                  '—'
                )}
              </div>
              <div className="cb-faint mt-1 text-xs tabular-nums">
                {latestMetric?.waist_cm != null ? (
                  <>
                    {isRtl ? 'الخصر' : 'Waist'}:{' '}
                    <span dir="ltr" className="inline-block">
                      {latestMetric.waist_cm} cm
                    </span>
                  </>
                ) : (
                  <span dir={deltas.muscleDelta === null ? undefined : 'ltr'} className="inline-block">
                    {fmtDelta(deltas.muscleDelta, 'kg')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Trend SVG Chart */}
          <section className="cb-pane p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--cb-text)]">
                  {isRtl ? 'منحنى تطور الوزن' : 'Weight Progression Chart'}
                </h2>
                <p className="cb-faint text-xs">
                  {selectedMember ? selectedMember.full_name : isRtl ? 'اختر مشتركاً' : 'Select a member'}
                </p>
              </div>
              <span className="cb-faint text-xs tabular-nums">
                {memberMetrics.length} {isRtl ? 'قياس مسجل' : 'entries'}
              </span>
            </div>
            {trendChart.pts.length > 0 ? (
              <div className="w-full overflow-x-auto">
                <svg viewBox={`0 0 ${trendChart.W} ${trendChart.H}`} className="h-[180px] w-full min-w-[460px]">
                  <path
                    d={trendChart.line}
                    fill="none"
                    stroke="var(--cb-primary)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {trendChart.pts.map((p, idx) => (
                    <g key={idx}>
                      <circle cx={p.x} cy={p.y} r="4" fill="var(--cb-primary)" />
                      <text x={p.x} y={p.y - 10} textAnchor="middle" fill="var(--cb-text)" fontSize="11" fontWeight="700">
                        {p.weight}
                      </text>
                      <text x={p.x} y={trendChart.H - 4} textAnchor="middle" fill="var(--cb-faint)" fontSize="10">
                        {p.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            ) : (
              <div className="cb-muted py-10 text-center text-sm">
                {selectedMember
                  ? isRtl
                    ? 'لا توجد قياسات مسجلة لهذا المشترك بعد.'
                    : 'No measurements logged yet.'
                  : isRtl
                    ? 'أضف مشتركاً أولاً لتسجيل قياسات جسمه.'
                    : 'Add a member first to track metrics.'}
              </div>
            )}
          </section>

          {/* Metrics History Table */}
          <div className="cb-pane overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                  <tr>
                    <th className="px-4 py-3 text-start">{isRtl ? 'التاريخ' : 'Date'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الوزن' : 'Weight'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'الطول' : 'Height'}</th>
                    <th className="px-4 py-3 text-start">BMI</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'دهون %' : 'Fat %'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'صدر / خصر / ذراع' : 'Chest/Waist/Arm'}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? 'حذف' : 'Delete'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cb-line)]">
                  {memberMetrics.map((m) => (
                    <tr key={m.id} className="cb-row">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums" dir="ltr">
                        {m.recorded_on}
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">
                        <span dir="ltr" className="inline-block">
                          {m.weight_kg} kg
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs cb-muted tabular-nums">
                        <span dir="ltr" className="inline-block">
                          {m.height_cm} cm
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold tabular-nums">{computeBmi(m.weight_kg, m.height_cm) ?? '—'}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {m.body_fat_pct != null ? (
                          <span dir="ltr" className="inline-block">
                            {m.body_fat_pct}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs cb-muted tabular-nums">
                        <span dir="ltr" className="inline-block">
                          {m.chest_cm ?? '—'} / {m.waist_cm ?? '—'} / {m.arm_cm ?? '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          aria-label={`Delete metric ${m.recorded_on}`}
                          onClick={() => updateOps((prev) => ({ ...prev, metrics: prev.metrics.filter((x) => x.id !== m.id) }))}
                          className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {memberMetrics.length === 0 && (
                    <tr>
                      <td colSpan={7} className="cb-muted px-4 py-8 text-center text-sm">
                        {isRtl ? 'السجل فارغ حالياً.' : 'No measurement history yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'programs' && (
        <div className="space-y-4">
          {/* Assigned programs for selected member */}
          {selectedMember && memberAssignments.length > 0 && (
            <section className="cb-pane p-4">
              <h3 className="mb-2 text-xs font-extrabold cb-muted">
                {isRtl ? `البرامج المسندة إلى ${selectedMember.full_name}` : `Assigned to ${selectedMember.full_name}`}
              </h3>
              <div className="divide-y divide-[var(--cb-line)]">
                {memberAssignments.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div>
                      <span className="font-bold text-[var(--cb-text)]">{a.program_name}</span>
                      <span className="cb-faint ms-2 text-xs tabular-nums" dir="ltr">
                        · {a.assigned_on}
                      </span>
                      {a.notes && <div className="cb-faint text-xs">{a.notes}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateOps((prev) => ({
                          ...prev,
                          assignments: prev.assignments.filter((x) => x.id !== a.id),
                        }))
                      }
                      className="text-xs font-semibold text-[var(--cb-down)] hover:underline"
                    >
                      {isRtl ? 'إزالة' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Program Templates Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {ops.programs.map((prog) => {
              const goal = GOAL_LABELS[prog.goal];
              return (
                <article key={prog.id} className="cb-pane flex flex-col justify-between gap-4 p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="cb-faint text-xs font-semibold">
                          {isRtl ? goal.ar : goal.en} · {prog.days.length}{' '}
                          {isRtl ? 'أيام تدريبية' : 'days'}
                        </div>
                        <h3 className="mt-0.5 text-base font-extrabold text-[var(--cb-text)]">{prog.name}</h3>
                      </div>
                      <ClipboardList className="h-5 w-5 shrink-0 text-[var(--cb-primary)]" />
                    </div>
                    <p className="cb-muted mt-1.5 text-xs">{prog.description}</p>

                    <div className="mt-4 divide-y divide-[var(--cb-line)] border-t border-[var(--cb-line)]">
                      {prog.days.map((d, i) => (
                        <div key={i} className="py-2.5 text-xs">
                          <div className="font-bold text-[var(--cb-text)]">{d.day_label}</div>
                          <div className="cb-muted mt-1 space-y-1">
                            {d.exercises.map((ex, j) => (
                              <div key={j} className="flex items-center justify-between gap-2">
                                <span>{ex.name}</span>
                                <span className="shrink-0 font-mono text-[11px] tabular-nums" dir="auto">
                                  {ex.sets}×{ex.reps}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--cb-line)] pt-3">
                    <button type="button" onClick={() => handlePrintProgram(prog)} className="cb-btn cb-btn-sm">
                      <Printer className="h-3.5 w-3.5" />
                      {isRtl ? 'طباعة الخطة' : 'Print Plan'}
                    </button>
                    <button
                      type="button"
                      disabled={!selectedMember}
                      onClick={() => setAssignModal(prog)}
                      className="cb-btn cb-btn-sport cb-btn-sm"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {isRtl ? 'إسناد للمشترك' : 'Assign'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Log Body Metric Modal */}
      {metricModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleSaveMetric} className="cb-float w-full max-w-lg space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'تسجيل قياس جسم جديد' : 'Log Body Measurement'}</h3>
              <button type="button" onClick={() => setMetricModal(false)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'التاريخ' : 'Date'}</label>
                <input
                  type="date"
                  dir="ltr"
                  value={mForm.recorded_on}
                  onChange={(e) => setMForm({ ...mForm, recorded_on: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الوزن (kg) *' : 'Weight (kg) *'}</label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  required
                  value={mForm.weight_kg}
                  onChange={(e) => setMForm({ ...mForm, weight_kg: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الطول (cm) *' : 'Height (cm) *'}</label>
                <input
                  type="number"
                  step="0.5"
                  dir="ltr"
                  required
                  value={mForm.height_cm}
                  onChange={(e) => setMForm({ ...mForm, height_cm: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الدهون (%)' : 'Body Fat %'}</label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  value={mForm.body_fat_pct}
                  onChange={(e) => setMForm({ ...mForm, body_fat_pct: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'العضل (kg)' : 'Muscle (kg)'}</label>
                <input
                  type="number"
                  step="0.1"
                  dir="ltr"
                  value={mForm.muscle_mass_kg}
                  onChange={(e) => setMForm({ ...mForm, muscle_mass_kg: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الخصر (cm)' : 'Waist (cm)'}</label>
                <input
                  type="number"
                  step="0.5"
                  dir="ltr"
                  value={mForm.waist_cm}
                  onChange={(e) => setMForm({ ...mForm, waist_cm: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الصدر (cm)' : 'Chest (cm)'}</label>
                <input
                  type="number"
                  step="0.5"
                  dir="ltr"
                  value={mForm.chest_cm}
                  onChange={(e) => setMForm({ ...mForm, chest_cm: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الذراع (cm)' : 'Arm (cm)'}</label>
                <input
                  type="number"
                  step="0.5"
                  dir="ltr"
                  value={mForm.arm_cm}
                  onChange={(e) => setMForm({ ...mForm, arm_cm: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الفخذ (cm)' : 'Thigh (cm)'}</label>
                <input
                  type="number"
                  step="0.5"
                  dir="ltr"
                  value={mForm.thigh_cm}
                  onChange={(e) => setMForm({ ...mForm, thigh_cm: e.target.value })}
                  className="cb-input"
                />
              </div>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'ملاحظات' : 'Notes'}</label>
              <input
                type="text"
                value={mForm.notes}
                onChange={(e) => setMForm({ ...mForm, notes: e.target.value })}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMetricModal(false)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ القياس' : 'Save Metric'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Program Modal */}
      {assignModal && selectedMember && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleAssignProgram} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <h3 className="text-base font-extrabold">{isRtl ? 'إسناد برنامج تدريبي' : 'Assign Program'}</h3>
            <div className="cb-well rounded-xl p-3 text-xs">
              <div className="font-bold">{assignModal.name}</div>
              <div className="cb-muted mt-0.5">{selectedMember.full_name}</div>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'توصية المدرب' : 'Coach Notes'}</label>
              <input
                type="text"
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder={isRtl ? 'مثال: 4 أسابيع ثم إعادة قياس' : 'e.g. 4 weeks then reassess'}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignModal(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تأكيد الإسناد' : 'Assign'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Program Modal */}
      {progModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleCreateProgram} className="cb-float w-full max-w-lg space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'إنشاء برنامج تدريبي' : 'New Workout Program'}</h3>
              <button type="button" onClick={() => setProgModal(false)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'اسم البرنامج *' : 'Program Name *'}</label>
                <input
                  type="text"
                  required
                  value={pForm.name}
                  onChange={(e) => setPForm({ ...pForm, name: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الهدف' : 'Goal'}</label>
                <select
                  value={pForm.goal}
                  onChange={(e) => setPForm({ ...pForm, goal: e.target.value as WorkoutProgram['goal'] })}
                  className="cb-input text-xs"
                >
                  {Object.entries(GOAL_LABELS).map(([id, lbl]) => (
                    <option key={id} value={id}>
                      {isRtl ? lbl.ar : lbl.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'عنوان اليوم' : 'Day Label'}</label>
                <input
                  type="text"
                  value={pForm.dayLabel}
                  onChange={(e) => setPForm({ ...pForm, dayLabel: e.target.value })}
                  className="cb-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'التمارين (سطر لكل تمرين: الاسم | مجموعات | تكرارات | راحة)' : 'Exercises (Name | Sets | Reps | Rest)'}
                </label>
                <textarea
                  rows={4}
                  value={pForm.exerciseLines}
                  onChange={(e) => setPForm({ ...pForm, exerciseLines: e.target.value })}
                  className="cb-input h-auto py-2 text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setProgModal(false)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ البرنامج' : 'Save Program'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
