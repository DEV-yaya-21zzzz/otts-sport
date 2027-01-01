export type AppRadius = 'sharp' | 'medium' | 'pill';
export type AppFontScale = 'sm' | 'md' | 'lg';
export type PaperWidthMm = 58 | 85;
export type GymExpenseCategory =
  | 'rent'
  | 'utilities'
  | 'maintenance'
  | 'salaries'
  | 'supplements'
  | 'cleaning'
  | 'other';

export interface GymExpense {
  id: string;
  date: string; // YYYY-MM-DD
  category: GymExpenseCategory;
  title: string;
  amount: number; // Whole DZD
  note?: string;
}

export interface GymUiPreferences {
  radius: AppRadius;
  fontScale: AppFontScale;
  sidebarCollapsed: boolean;
  logoDataUrl: string | null;
  defaultPaperWidth: PaperWidthMm;
  printerCopies: number;
  cardScannerTheme: 'dark' | 'light';
}

const PREFS_KEY = 'otts_gym_ui_prefs_v1';
const EXPENSES_KEY = 'otts_gym_expenses_v1';

export const DEFAULT_UI_PREFS: GymUiPreferences = {
  radius: 'pill',
  fontScale: 'md',
  sidebarCollapsed: false,
  logoDataUrl: null,
  defaultPaperWidth: 85,
  printerCopies: 1,
  cardScannerTheme: 'dark',
};

export const EXPENSE_CATEGORIES: Array<{ id: GymExpenseCategory; ar: string; en: string }> = [
  { id: 'rent', ar: 'كراء القاعة', en: 'Gym Rent' },
  { id: 'utilities', ar: 'كهرباء وماء وغاز', en: 'Utilities' },
  { id: 'maintenance', ar: 'صيانة الأجهزة والآلات', en: 'Equipment Maintenance' },
  { id: 'salaries', ar: 'رواتب المدربين والاستقبال', en: 'Staff & Coaches' },
  { id: 'supplements', ar: 'تموين المكملات والمشروبات', en: 'Supplements Restock' },
  { id: 'cleaning', ar: 'تنظيف ولوازم صحية', en: 'Cleaning & Hygiene' },
  { id: 'other', ar: 'مصاريف أخرى', en: 'Other' },
];

export function loadUiPrefs(): GymUiPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFS };
    const parsed = JSON.parse(raw) as Partial<GymUiPreferences>;
    return {
      radius: parsed.radius === 'sharp' || parsed.radius === 'medium' || parsed.radius === 'pill' ? parsed.radius : 'pill',
      fontScale: parsed.fontScale === 'sm' || parsed.fontScale === 'md' || parsed.fontScale === 'lg' ? parsed.fontScale : 'md',
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      logoDataUrl: typeof parsed.logoDataUrl === 'string' ? parsed.logoDataUrl : null,
      defaultPaperWidth: parsed.defaultPaperWidth === 58 ? 58 : 85,
      printerCopies: Math.max(1, Math.min(5, Number(parsed.printerCopies) || 1)),
      cardScannerTheme: parsed.cardScannerTheme === 'light' ? 'light' : 'dark',
    };
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export function saveUiPrefs(prefs: GymUiPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function loadGymExpenses(): GymExpense[] {
  try {
    const raw = localStorage.getItem(EXPENSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GymExpense[]) : [];
  } catch {
    return [];
  }
}

export function saveGymExpenses(items: GymExpense[]): void {
  try {
    localStorage.setItem(EXPENSES_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

// Lightweight sync Code128B encoder for instant zero-flicker SVG barcode on the 3D card flip
const C128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
];

export function encodeCode128Bars(text: string): { bars: Array<{ x: number; w: number }>; total: number } {
  const clean = (text || 'OTTS-0001').replace(/[^\x20-\x7E]/g, '').trim() || 'OTTS-0001';
  let checksum = 104;
  const codes = [104];
  for (let i = 0; i < clean.length; i++) {
    const val = clean.charCodeAt(i) - 32;
    if (val >= 0 && val <= 94) {
      codes.push(val);
      checksum += val * (i + 1);
    }
  }
  codes.push(checksum % 103);
  codes.push(106);

  const bars: Array<{ x: number; w: number }> = [];
  let x = 0;
  for (const c of codes) {
    const pat = C128_PATTERNS[c];
    for (let j = 0; j < pat.length; j++) {
      const w = parseInt(pat[j], 10);
      if (j % 2 === 0) bars.push({ x, w });
      x += w;
    }
  }
  return { bars, total: x };
}

export function playStatusTone(kind: 'allowed' | 'warning' | 'denied'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.08, now);

    if (kind === 'allowed') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (kind === 'warning') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(440, now + 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.32);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(160, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.34);
    }
  } catch {
    // ignore audio block errors
  }
}

export function exportJsonBackup(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
