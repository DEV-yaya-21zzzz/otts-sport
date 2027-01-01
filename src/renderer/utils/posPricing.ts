import type { PosItemKind } from '../../shared/types';

export interface PosPricingLine {
  kind: PosItemKind;
  qty: number;
  unit_price: number;
}

export interface PosPricingInput {
  lines: PosPricingLine[];
  discountProducts: number;
  discountSessions: number;
  discountServices: number;
  redeemPoints: number;
  availablePoints: number;
  loyaltyEnabled: boolean;
  pointValueDzd: number;
}

export interface PosPricingResult {
  itemCount: number;
  productsSubtotal: number;
  sessionsSubtotal: number;
  servicesSubtotal: number;
  subtotal: number;
  appliedProductDiscount: number;
  appliedSessionDiscount: number;
  appliedServiceDiscount: number;
  manualDiscountTotal: number;
  pointsRedeemed: number;
  pointsDiscount: number;
  totalDiscount: number;
  total: number;
}

function clampInt(value: number, min: number, max: number): number {
  const n = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(min, Math.min(max, n));
}

export function classifyPosKind(kind?: PosItemKind, productId?: number | null): 'products' | 'sessions' | 'services' {
  if (kind === 'product') return 'products';
  if (kind === 'session' || kind === 'card') return 'sessions';
  if (kind === 'service' || kind === 'subscription') return 'services';
  return productId !== null && productId !== undefined ? 'products' : 'services';
}

export function computePosTotals(input: PosPricingInput): PosPricingResult {
  let productsSubtotal = 0;
  let sessionsSubtotal = 0;
  let servicesSubtotal = 0;
  let itemCount = 0;

  for (const line of input.lines) {
    const qty = Math.max(0, Math.round(line.qty));
    const price = Math.max(0, Math.round(line.unit_price));
    const lineTotal = qty * price;
    itemCount += qty;
    const bucket = classifyPosKind(line.kind);
    if (bucket === 'products') productsSubtotal += lineTotal;
    else if (bucket === 'sessions') sessionsSubtotal += lineTotal;
    else servicesSubtotal += lineTotal;
  }

  const subtotal = productsSubtotal + sessionsSubtotal + servicesSubtotal;
  const appliedProductDiscount = clampInt(input.discountProducts, 0, productsSubtotal);
  const appliedSessionDiscount = clampInt(input.discountSessions, 0, sessionsSubtotal);
  const appliedServiceDiscount = clampInt(input.discountServices, 0, servicesSubtotal);
  const manualDiscountTotal = appliedProductDiscount + appliedSessionDiscount + appliedServiceDiscount;

  const afterManual = Math.max(0, subtotal - manualDiscountTotal);
  const maxPointsByTotal =
    input.loyaltyEnabled && input.pointValueDzd > 0 ? Math.floor(afterManual / input.pointValueDzd) : 0;
  const pointsRedeemed = input.loyaltyEnabled
    ? Math.max(0, Math.min(Math.floor(input.availablePoints), Math.floor(input.redeemPoints || 0), maxPointsByTotal))
    : 0;
  const pointsDiscount = pointsRedeemed * Math.max(0, input.pointValueDzd);

  const totalDiscount = Math.min(subtotal, manualDiscountTotal + pointsDiscount);
  const total = subtotal - totalDiscount;

  return {
    itemCount,
    productsSubtotal,
    sessionsSubtotal,
    servicesSubtotal,
    subtotal,
    appliedProductDiscount,
    appliedSessionDiscount,
    appliedServiceDiscount,
    manualDiscountTotal,
    pointsRedeemed,
    pointsDiscount,
    totalDiscount,
    total,
  };
}
