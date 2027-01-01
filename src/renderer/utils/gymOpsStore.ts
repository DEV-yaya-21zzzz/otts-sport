import type {
  FullBackupPayload,
  GymOpsData,
  WorkoutProgram,
} from '../../shared/types';
import {
  DEFAULT_UI_PREFS,
  loadGymExpenses,
  loadUiPrefs,
  saveGymExpenses,
  saveUiPrefs,
} from './gymStore';

export const OPS_STORAGE_KEY = 'otts_gym_ops_v1';
const WEB_DB_KEY = 'otts_gym_pro_web_db_v1';

export const DEFAULT_WORKOUT_PROGRAMS: WorkoutProgram[] = [
  {
    id: 'tpl-hypertrophy-ppl',
    name: 'تضخيم عضلي — Push / Pull / Legs',
    goal: 'hypertrophy',
    level: 'intermediate',
    description: 'برنامج متكامل من 3 أيام متكررة لتطوير الكتلة العضلية والقوة المتوازنة.',
    days: [
      {
        day_label: 'اليوم 1 — دفع (صدر / كتف / تراي)',
        exercises: [
          { name: 'ضغط بار مستوي (Bench Press)', sets: 4, reps: '8-10', rest_sec: 90 },
          { name: 'ضغط دامبل مائل (Incline DB Press)', sets: 3, reps: '10-12', rest_sec: 75 },
          { name: 'رفرفة جانبية للكتف (Lateral Raise)', sets: 4, reps: '12-15', rest_sec: 60 },
          { name: 'دفع ترايسبس بالكابل (Rope Pushdown)', sets: 3, reps: '12-15', rest_sec: 60 },
        ],
      },
      {
        day_label: 'اليوم 2 — سحب (ظهر / باي / كتف خلفي)',
        exercises: [
          { name: 'سحب علوي واسع (Lat Pulldown)', sets: 4, reps: '10-12', rest_sec: 90 },
          { name: 'تجديف بار (Barbell Row)', sets: 4, reps: '8-10', rest_sec: 90 },
          { name: 'فيس بول (Face Pull)', sets: 3, reps: '15', rest_sec: 60 },
          { name: 'تبادل بايسبس بالدامبل (DB Curl)', sets: 3, reps: '10-12', rest_sec: 60 },
        ],
      },
      {
        day_label: 'اليوم 3 — أرجل وبطن',
        exercises: [
          { name: 'سكوات (Back Squat)', sets: 4, reps: '6-8', rest_sec: 120 },
          { name: 'مكبس أرجل (Leg Press)', sets: 3, reps: '10-12', rest_sec: 90 },
          { name: 'رفع خلفية الفخذ (Leg Curl)', sets: 3, reps: '12-15', rest_sec: 60 },
          { name: 'بطن معلق أو بلانك', sets: 3, reps: '45 ثانية', rest_sec: 45 },
        ],
      },
    ],
  },
  {
    id: 'tpl-fat-loss-fullbody',
    name: 'تنشيف وحرق دهون — شامل + كارديو',
    goal: 'fat_loss',
    level: 'beginner',
    description: 'برنامج 3 أيام أسبوعياً يجمع بين المقاومة الدائرية وتمارين الكارديو المعتدلة.',
    days: [
      {
        day_label: 'اليوم 1 — جسم كامل + مشي مائل',
        exercises: [
          { name: 'جوبلت سكوات (Goblet Squat)', sets: 3, reps: '12-15', rest_sec: 60 },
          { name: 'ضغط صدر بالجهاز', sets: 3, reps: '12', rest_sec: 60 },
          { name: 'سحب جالس للظهر', sets: 3, reps: '12', rest_sec: 60 },
          { name: 'كارديو: مشي سريع مائل 20 د', sets: 1, reps: '20 دقيقة', rest_sec: 0 },
        ],
      },
      {
        day_label: 'اليوم 2 — تحمل عضلي وكور',
        exercises: [
          { name: 'لانجز متبادل (Walking Lunges)', sets: 3, reps: '12 لكل رجل', rest_sec: 60 },
          { name: 'ضغط كتف بالدامبل', sets: 3, reps: '12', rest_sec: 60 },
          { name: 'بلانك (Plank)', sets: 3, reps: '45-60 ثانية', rest_sec: 45 },
          { name: 'دراجة هوائية HIIT', sets: 1, reps: '15 دقيقة', rest_sec: 0 },
        ],
      },
    ],
  },
  {
    id: 'tpl-strength-4day',
    name: 'تأسيس القوة — علوي / سفلي',
    goal: 'strength',
    level: 'advanced',
    description: 'برنامج يركز على التدرج في الأوزان للرفعات المركبة الأساسية.',
    days: [
      {
        day_label: 'علوي (قوة)',
        exercises: [
          { name: 'ضغط بار مستوي', sets: 5, reps: '5', rest_sec: 150 },
          { name: 'تجديف بار ثقيل', sets: 4, reps: '6', rest_sec: 120 },
          { name: 'ضغط كتف بار واقف', sets: 4, reps: '6', rest_sec: 120 },
        ],
      },
      {
        day_label: 'سفلي (قوة)',
        exercises: [
          { name: 'سكوات خلفي', sets: 5, reps: '5', rest_sec: 150 },
          { name: 'ديدلفت روماني (RDL)', sets: 4, reps: '6-8', rest_sec: 120 },
          { name: 'سمانة واقف (Standing Calf Raise)', sets: 4, reps: '12', rest_sec: 60 },
        ],
      },
    ],
  },
];

export function createDefaultOpsData(): GymOpsData {
  return {
    version: 1,
    coaches: [],
    classes: [],
    metrics: [],
    programs: DEFAULT_WORKOUT_PROGRAMS.map((p) => ({
      ...p,
      days: p.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e })) })),
    })),
    assignments: [],
    freezes: [],
    transfers: [],
    shifts: [],
    payouts: [],
  };
}

export function loadGymOps(): GymOpsData {
  try {
    const raw = localStorage.getItem(OPS_STORAGE_KEY);
    if (!raw) return createDefaultOpsData();
    const parsed = JSON.parse(raw) as Partial<GymOpsData>;
    return {
      version: 1,
      coaches: Array.isArray(parsed.coaches) ? parsed.coaches : [],
      classes: Array.isArray(parsed.classes) ? parsed.classes : [],
      metrics: Array.isArray(parsed.metrics) ? parsed.metrics : [],
      programs:
        Array.isArray(parsed.programs) && parsed.programs.length > 0
          ? parsed.programs
          : DEFAULT_WORKOUT_PROGRAMS,
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      freezes: Array.isArray(parsed.freezes) ? parsed.freezes : [],
      transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
      shifts: Array.isArray(parsed.shifts) ? parsed.shifts : [],
      payouts: Array.isArray(parsed.payouts) ? parsed.payouts : [],
    };
  } catch {
    return createDefaultOpsData();
  }
}

export function saveGymOps(data: GymOpsData): void {
  try {
    localStorage.setItem(OPS_STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event('otts-ops-updated'));
  } catch {
    // ignore quota errors
  }
}

export function buildFullBackupPayload(): FullBackupPayload {
  let webDb: unknown = null;
  try {
    const raw = localStorage.getItem(WEB_DB_KEY);
    webDb = raw ? JSON.parse(raw) : null;
  } catch {
    webDb = null;
  }
  return {
    backup_version: 2,
    exported_at: new Date().toISOString(),
    webDb,
    expenses: loadGymExpenses(),
    uiPrefs: loadUiPrefs(),
    ops: loadGymOps(),
  };
}

export function applyFullBackupPayload(payload: FullBackupPayload): void {
  if (payload.webDb && typeof payload.webDb === 'object') {
    localStorage.setItem(WEB_DB_KEY, JSON.stringify(payload.webDb));
  }
  if (Array.isArray(payload.expenses)) {
    saveGymExpenses(payload.expenses);
  }
  if (payload.uiPrefs && typeof payload.uiPrefs === 'object') {
    saveUiPrefs({ ...DEFAULT_UI_PREFS, ...payload.uiPrefs });
  }
  if (payload.ops && typeof payload.ops === 'object') {
    saveGymOps(payload.ops);
  }
}

export function genOpsId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
