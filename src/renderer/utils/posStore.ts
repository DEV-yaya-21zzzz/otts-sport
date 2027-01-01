import type { PaymentMethod, PosItemKind } from '../../shared/types';

export type PosDisplayPayment = 'cash' | 'card' | 'baridimob' | 'credit' | 'mixed';

export interface PosCartLine {
  key: string;
  kind: PosItemKind;
  product_id?: number | null;
  plan_id?: number | null;
  label: string;
  barcode?: string;
  category?: string;
  unit_price: number;
  qty: number;
  stock_qty?: number | null;
  is_service?: boolean;
  custom_price?: boolean;
}

export interface ParkedCart {
  id: string;
  label: string;
  cart: PosCartLine[];
  memberId: number | null;
  discountMode: 'percent' | 'amount';
  discountInput: string;
  discountProducts: number;
  discountSessions: number;
  discountServices: number;
  payment: PosDisplayPayment;
  at: string;
}

export interface PosTemplate {
  id: string;
  name: string;
  note: string;
  items: PosCartLine[];
  discountMode: 'percent' | 'amount';
  discountValue: number;
  createdAt: string;
}

export interface ShiftMovement {
  id: string;
  type: 'in' | 'out';
  amount: number;
  note: string;
  at: string;
}

export interface PosShift {
  id: string;
  openedAt: string;
  openedBy: string;
  openingFloat: number;
  movements: ShiftMovement[];
  closedAt?: string;
  countedCash?: number;
  expectedCash?: number;
  difference?: number;
}

const PARKED_KEY = 'otts_gym_pos_parked_v1';
const TEMPLATES_KEY = 'otts_gym_pos_templates_v1';
const SHIFT_KEY = 'otts_gym_pos_shift_v1';
const SHIFT_HISTORY_KEY = 'otts_gym_pos_shift_history_v1';

export type ParsedBarcodeCommand =
  | { type: 'set_pending'; qty: number }
  | { type: 'set_last_qty'; qty: number }
  | { type: 'code'; code: string; inlineQty: number | null };

/**
 * Parses ERP-OTTS-VII barcode bar commands:
 * - "5*" -> set pending multiplier for next scan
 * - "*5" -> set quantity of the active/top cart line to 5
 * - "5*613000100001" -> add 5 units of barcode 613000100001
 * - "OTTS-ABCD1234" -> plain code scan
 */
export function parseBarcodeCommand(raw: string): ParsedBarcodeCommand | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const prefixOnly = /^(\d{1,4})\s*[*×]$/.exec(trimmed);
  if (prefixOnly) {
    return { type: 'set_pending', qty: Math.max(1, Math.min(9999, Number(prefixOnly[1]))) };
  }

  const postfixOnly = /^[*×]\s*(\d{1,4})$/.exec(trimmed);
  if (postfixOnly) {
    return { type: 'set_last_qty', qty: Math.max(1, Math.min(9999, Number(postfixOnly[1]))) };
  }

  const combined = /^(\d{1,4})\s*[*×]\s*(.+)$/.exec(trimmed);
  if (combined) {
    return {
      type: 'code',
      code: combined[2].trim(),
      inlineQty: Math.max(1, Math.min(9999, Number(combined[1]))),
    };
  }

  return { type: 'code', code: trimmed, inlineQty: null };
}

export function mapDisplayPaymentToApi(p: PosDisplayPayment): PaymentMethod {
  if (p === 'credit') return 'credit';
  if (p === 'mixed') return 'mixed';
  return 'cash';
}

export function computeShiftDrawer(params: {
  openingFloat: number;
  cashSales: number;
  movements: ShiftMovement[];
}): { cashIn: number; cashOut: number; expectedCash: number } {
  let cashIn = 0;
  let cashOut = 0;
  for (const m of params.movements) {
    const amt = Math.max(0, Math.round(m.amount || 0));
    if (m.type === 'in') cashIn += amt;
    else cashOut += amt;
  }
  const expectedCash = Math.max(
    0,
    Math.round((params.openingFloat || 0) + (params.cashSales || 0) + cashIn - cashOut)
  );
  return { cashIn, cashOut, expectedCash };
}

export function loadParkedCarts(): ParkedCart[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PARKED_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveParkedCarts(list: ParkedCart[]): void {
  try {
    localStorage.setItem(PARKED_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function loadPosTemplates(): PosTemplate[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TEMPLATES_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function savePosTemplates(list: PosTemplate[]): void {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function loadActiveShift(): PosShift | null {
  try {
    const raw = localStorage.getItem(SHIFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PosShift;
    return parsed && !parsed.closedAt ? parsed : null;
  } catch {
    return null;
  }
}

export function saveActiveShift(shift: PosShift | null): void {
  try {
    if (shift) localStorage.setItem(SHIFT_KEY, JSON.stringify(shift));
    else localStorage.removeItem(SHIFT_KEY);
  } catch {
    // ignore
  }
}

export function archiveClosedShift(shift: PosShift): void {
  try {
    const raw = JSON.parse(localStorage.getItem(SHIFT_HISTORY_KEY) || '[]');
    const history = Array.isArray(raw) ? raw : [];
    localStorage.setItem(SHIFT_HISTORY_KEY, JSON.stringify([shift, ...history].slice(0, 30)));
  } catch {
    // ignore
  }
}

export function playScanBeep(freq = 1240): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 150);
  } catch {
    // Web Audio unavailable
  }
}
