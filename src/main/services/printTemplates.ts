import bwipjs from 'bwip-js';
import type { AppSettings, Invoice, Member } from '../../shared/types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function renderCode128Svg(code: string): Promise<string> {
  return bwipjs.toSVG({
    bcid: 'code128',
    text: code,
    scale: 2,
    height: 11,
    includetext: true,
    textxalign: 'center',
    textsize: 9,
  });
}

/**
 * Determine the Arabic membership tier badge label from the member's active subscription plan.
 */
export function resolveMemberTier(member: Member, override?: string): {
  label: string;
  accent: string;
  accentText: string;
} {
  const custom = override?.trim();
  const planName = (member.active_sub?.plan_name ?? '').toLowerCase();
  const price = member.active_sub?.price_paid ?? 0;

  const label =
    custom ||
    (planName.includes('vip') || planName.includes('مفتوح') || price >= 2000
      ? 'زبون VIP'
      : planName.includes('عليا') || planName.includes('بلس') || planName.includes('plus')
        ? 'الفئة العليا'
        : planName.includes('قياسي') || planName.includes('متوسط') || price >= 1500
          ? 'زبون متوسط'
          : 'زبون عادي');

  if (label.includes('VIP')) {
    return { label, accent: '#ea580c', accentText: '#ffffff' };
  }
  if (label.includes('العليا')) {
    return { label, accent: '#d97706', accentText: '#18181b' };
  }
  if (label.includes('متوسط')) {
    return { label, accent: '#3f3f46', accentText: '#fafafa' };
  }
  return { label, accent: '#71717a', accentText: '#ffffff' };
}

const CARD_CONNECTING_LEFT = new Set([
  'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'ي', 'ئ', 'ـ',
]);
const CARD_ARABIC_LETTER = /[\u0621-\u064A]/;

function applyCardKashida(text: string, enabled: boolean): string {
  const trimmed = (text || '').trim();
  if (!trimmed) return '—';
  if (!enabled || trimmed.includes('ـ')) return trimmed;
  return trimmed
    .split(/\s+/)
    .map((word) => {
      const chars = Array.from(word);
      if (chars.length < 3) return word;
      for (let i = chars.length - 2; i >= 1; i--) {
        if (CARD_CONNECTING_LEFT.has(chars[i]) && CARD_ARABIC_LETTER.test(chars[i + 1])) {
          if (chars[i] === 'ل' && 'اأإآ'.includes(chars[i + 1])) continue;
          chars.splice(i + 1, 0, 'ـ', 'ـ');
          break;
        }
      }
      return chars.join('');
    })
    .join(' ');
}

function splitCardName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '—', lastName: '—' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '—' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function formatCardDays(n: number): string {
  const num = Math.max(0, Math.round(n));
  if (num === 0) return 'منتهي (0)';
  if (num === 1) return 'يوم واحد';
  if (num === 2) return 'يومان';
  if (num >= 3 && num <= 10) return `${num} أيام`;
  return `${num} يوم`;
}

function getCardDaysRemaining(member: Member): number {
  const endsOn = member.active_sub?.ends_on;
  if (!endsOn) return 0;
  const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${endsOn.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(endMs)) return 0;
  return Math.max(0, Math.round((endMs - todayMs) / 86400000));
}

function resolveCardPlanTitle(member: Member, override?: string): string {
  const custom = override?.trim();
  if (custom) return custom;
  const planName = (member.active_sub?.plan_name ?? '').toLowerCase();
  if (planName.includes('سنو') || planName.includes('year')) return 'الاشتراك السنوي';
  if (planName.includes('أسبوع') || planName.includes('اسبوع') || planName.includes('week')) return 'الاشتراك الأسبوعي';
  if (planName.includes('شهر') || planName.includes('vip') || planName.includes('مفتوح') || planName.includes('قياسي') || planName.includes('اقتصادي')) {
    return 'الاشتراك الشهري';
  }
  return member.active_sub?.plan_name || 'الاشتراك الشهري';
}

/**
 * Generate printable HTML for a standard CR80 matte membership card (85.6mm x 53.98mm)
 * following the user's architectural grid design (Matte Dark & Matte White editions):
 * Amiri header + monochrome verified badge + matte metallic EMV chip,
 * 2-column Name grid, 4-column Metadata grid, and full-width Code128 barcode strip.
 */
export async function buildMemberCardHtml(
  member: Member,
  settings: AppSettings,
  options?: { theme?: 'dark' | 'light'; tierLabel?: string; kashida?: boolean }
): Promise<string> {
  const theme = options?.theme ?? 'dark';
  const isDark = theme === 'dark';
  const kashida = options?.kashida ?? true;
  const barcodeSvg = await bwipjs.toSVG({
    bcid: 'code128',
    text: member.code,
    scale: 2,
    height: 11,
    includetext: false,
  });

  const { firstName, lastName } = splitCardName(member.full_name);
  const planTitle = applyCardKashida(resolveCardPlanTitle(member, options?.tierLabel), kashida);
  const firstLabel = applyCardKashida(firstName, kashida);
  const lastLabel = applyCardKashida(lastName, kashida);
  const serial = `SN-${member.code.replace(/^OTTS-/i, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || String(member.id).padStart(6, '0')}`;
  const memberNum = `#${String(member.id).padStart(4, '0')}`;
  const phone = member.phone || settings.gym_phone || '—';
  const daysLabel = formatCardDays(getCardDaysRemaining(member));

  const bg = isDark ? '#121316' : '#ffffff';
  const outerBorder = isDark ? 'rgba(255,255,255,0.14)' : '#d4d4d8';
  const gridLine = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(17,18,21,0.03)';
  const cellBg = isDark ? '#181a1f' : '#f6f7f9';
  const cellBorder = isDark ? 'rgba(255,255,255,0.1)' : '#e4e4e7';
  const labelColor = isDark ? '#9ca3af' : '#52525b';
  const valueColor = isDark ? '#f9fafb' : '#111215';
  const titleColor = isDark ? '#ffffff' : '#09090b';
  const badgeFill = isDark ? '#e4e4e7' : '#18181b';
  const badgeCheck = isDark ? '#111215' : '#ffffff';
  const chipBg = isDark ? '#27272a' : '#f4f4f5';
  const chipStroke = isDark ? '#71717a' : '#a1a1aa';
  const chipLine = isDark ? '#52525b' : '#d4d4d8';
  const stripBorder = isDark ? 'rgba(255,255,255,0.12)' : '#d4d4d8';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@500;600;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet" />
<style>
  @page { size: 85.6mm 53.98mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: ${bg};
    font-family: "IBM Plex Sans Arabic", "Rubik", system-ui, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .card {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 3.6mm 4.2mm 3mm;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background: ${bg};
    color: ${valueColor};
    border: 0.35mm solid ${outerBorder};
    border-radius: 3.2mm;
  }
  .texture {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-image:
      linear-gradient(${gridLine} 1px, transparent 1px),
      linear-gradient(90deg, ${gridLine} 1px, transparent 1px);
    background-size: 4.5mm 4.5mm;
  }
  .layer {
    position: relative;
    z-index: 2;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 2mm;
  }
  .title-wrap {
    display: flex;
    align-items: center;
    gap: 1.5mm;
    min-width: 0;
  }
  .plan-title {
    font-family: "Amiri", "Rubik", serif;
    font-feature-settings: "swsh" 1, "cswh" 1, "calt" 1, "liga" 1;
    font-size: 13pt;
    font-weight: 700;
    line-height: 1.15;
    color: ${titleColor};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .verified {
    width: 4mm;
    height: 4mm;
    flex-shrink: 0;
  }
  .chip {
    width: 6.2mm;
    height: 4.4mm;
    flex-shrink: 0;
    opacity: 0.85;
  }
  .grid-body {
    display: flex;
    flex-direction: column;
    gap: 1.6mm;
    margin: auto 0;
    padding: 0.8mm 0;
  }
  .row-names {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.8mm;
  }
  .row-meta {
    display: grid;
    grid-template-columns: 1.05fr 0.82fr 1.28fr 0.85fr;
    gap: 1.3mm;
  }
  .cell {
    background: ${cellBg};
    border: 0.25mm solid ${cellBorder};
    border-radius: 1.8mm;
    padding: 1.1mm 2mm 1.2mm;
    min-width: 0;
  }
  .cell-meta {
    background: ${cellBg};
    border: 0.25mm solid ${cellBorder};
    border-radius: 1.8mm;
    padding: 1mm 1.4mm;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .label {
    font-size: 5.5pt;
    line-height: 1.2;
    font-weight: 600;
    color: ${labelColor};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .val-name {
    font-family: "Amiri", "Rubik", serif;
    font-feature-settings: "swsh" 1, "cswh" 1, "calt" 1;
    font-size: 10.5pt;
    line-height: 1.22;
    font-weight: 700;
    color: ${valueColor};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 0.2mm;
  }
  .val-meta {
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 6.2pt;
    line-height: 1.35;
    font-weight: 700;
    color: ${valueColor};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    direction: ltr;
    unicode-bidi: isolate;
    text-align: right;
    margin-top: 0.4mm;
  }
  .val-days {
    font-family: "Amiri", "Rubik", serif;
    font-size: 8pt;
    line-height: 1.2;
    font-weight: 700;
    color: ${valueColor};
    direction: rtl;
    text-align: right;
    margin-top: 0.3mm;
    white-space: nowrap;
  }
  .barcode-strip {
    background: #ffffff;
    border: 0.25mm solid ${stripBorder};
    border-radius: 1.6mm;
    padding: 1.1mm 2.2mm 0.8mm;
    text-align: center;
  }
  .barcode-strip svg {
    display: block;
    width: 100%;
    height: 8.6mm;
  }
  .barcode-text {
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 5.8pt;
    font-weight: 700;
    color: #111215;
    letter-spacing: 0.18em;
    line-height: 1.1;
    margin-top: 0.5mm;
    direction: ltr;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="texture"></div>

    <div class="layer header">
      <div class="title-wrap">
        <span class="plan-title">${escapeHtml(planTitle)}</span>
        <svg class="verified" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2L14.6 4.1L17.9 3.7L18.9 6.9L21.7 8.7L20.8 11.9L22 15L19.4 17.1L19 20.4L15.7 20.8L13.5 23.2L10.5 21.8L7.3 22.8L5.5 20L2.3 19.1L2.7 15.8L0.6 13.2L2.5 10.5L2.1 7.2L5.3 6.2L7.1 3.4L10.3 4.3L12 2Z" fill="${badgeFill}"/>
          <path d="M8.5 12.3L10.8 14.6L15.8 9.4" stroke="${badgeCheck}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <svg class="chip" viewBox="0 0 36 26" fill="none" aria-hidden="true">
        <rect x="0.75" y="0.75" width="34.5" height="24.5" rx="4.5" fill="${chipBg}" stroke="${chipStroke}" stroke-width="1"/>
        <path d="M12 1V25M24 1V25M1 9H12M24 9H35M1 17H12M24 17H35" stroke="${chipLine}" stroke-width="1"/>
      </svg>
    </div>

    <div class="layer grid-body">
      <div class="row-names">
        <div class="cell">
          <div class="label">الاسم</div>
          <div class="val-name">${escapeHtml(firstLabel)}</div>
        </div>
        <div class="cell">
          <div class="label">اللقب</div>
          <div class="val-name">${escapeHtml(lastLabel)}</div>
        </div>
      </div>

      <div class="row-meta">
        <div class="cell-meta">
          <div class="label">الرقم التسلسلي</div>
          <div class="val-meta">${escapeHtml(serial)}</div>
        </div>
        <div class="cell-meta">
          <div class="label">رقم المشترك</div>
          <div class="val-meta">${escapeHtml(memberNum)}</div>
        </div>
        <div class="cell-meta">
          <div class="label">رقم الهاتف</div>
          <div class="val-meta">${escapeHtml(phone)}</div>
        </div>
        <div class="cell-meta">
          <div class="label">أيام الاشتراك</div>
          <div class="val-days">${escapeHtml(daysLabel)}</div>
        </div>
      </div>
    </div>

    <div class="layer barcode-strip">
      ${barcodeSvg}
      <div class="barcode-text">${escapeHtml(member.code.toUpperCase())}</div>
    </div>
  </div>
</body>
</html>`;
}

const KIND_LABELS_AR: Record<string, string> = {
  product: 'منتج',
  session: 'حصة',
  service: 'خدمة',
  subscription: 'اشتراك',
  card: 'بطاقة',
};

const PAYMENT_LABELS_AR: Record<string, string> = {
  cash: 'نقداً (كاش)',
  credit: 'كريدي كامل',
  mixed: 'دفع جزئي + كريدي',
};

// Lightweight sync Code128B SVG renderer so thermal receipts include a scannable barcode without async breakage
const RECEIPT_C128_PATTERNS = [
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

function renderInvoiceBarcodeSvg(code: string): string {
  const clean = (code || 'INV').replace(/[^\x20-\x7E]/g, '').trim() || 'INV';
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

  let x = 0;
  const rects: string[] = [];
  for (const c of codes) {
    const pat = RECEIPT_C128_PATTERNS[c];
    for (let j = 0; j < pat.length; j++) {
      const w = parseInt(pat[j], 10);
      if (j % 2 === 0) {
        rects.push(`<rect x="${x}" y="0" width="${w}" height="32" fill="#000"/>`);
      }
      x += w;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} 32" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`;
}

/**
 * Generate printable HTML for 58mm, 80mm, or 85mm thermal receipt printers.
 */
export function buildThermalReceiptHtml(
  invoice: Invoice,
  settings: AppSettings,
  options?: { paperWidthMm?: 58 | 80 | 85 }
): string {
  const paperWidthMm: 58 | 80 | 85 =
    options?.paperWidthMm === 58 ? 58 : options?.paperWidthMm === 80 ? 80 : 85;
  const isNarrow = paperWidthMm === 58;
  const contentWidthMm = isNarrow ? 52 : paperWidthMm - 6;

  const baseFont = isNarrow ? '8.5pt' : '9.5pt';
  const titleFont = isNarrow ? '11pt' : '13.5pt';
  const mutedFont = isNarrow ? '7.2pt' : '8.2pt';
  const grandFont = isNarrow ? '10.5pt' : '12.5pt';
  const barcodeHeight = isNarrow ? '9mm' : '11mm';

  const rows = (invoice.items ?? [])
    .map((item) => {
      const kindTag = item.kind && KIND_LABELS_AR[item.kind] ? ` [${KIND_LABELS_AR[item.kind]}]` : '';
      const lineTotal = (item.qty * item.unit_price).toLocaleString('en-US');
      return isNarrow
        ? `
      <tr>
        <td colspan="2" class="item-name">${escapeHtml(item.label)}<span class="kind">${escapeHtml(kindTag)}</span></td>
      </tr>
      <tr class="item-sub">
        <td>${item.qty} × ${item.unit_price.toLocaleString('en-US')} دج</td>
        <td class="num"><strong>${lineTotal} دج</strong></td>
      </tr>`
        : `
      <tr>
        <td class="item-name">${escapeHtml(item.label)}<span class="kind">${escapeHtml(kindTag)}</span></td>
        <td class="num qty">${item.qty}</td>
        <td class="num unit">${item.unit_price.toLocaleString('en-US')}</td>
        <td class="num"><strong>${lineTotal} دج</strong></td>
      </tr>`;
    })
    .join('');

  const dProducts = invoice.discount_products ?? 0;
  const dSessions = invoice.discount_sessions ?? 0;
  const dServices = invoice.discount_services ?? 0;
  const hasTargetedDiscounts = dProducts > 0 || dSessions > 0 || dServices > 0;
  const barcodeSvg = renderInvoiceBarcodeSvg(invoice.number);
  const paymentLabel = PAYMENT_LABELS_AR[invoice.payment_method] ?? invoice.payment_method;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@500;600;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet" />
<style>
  @page { size: ${paperWidthMm}mm auto; margin: 2mm; }
  * { box-sizing: border-box; font-family: "IBM Plex Sans Arabic", "Rubik", "Segoe UI", Tahoma, sans-serif; color: #000; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    width: ${contentWidthMm}mm;
    margin: 0 auto;
    padding: 2mm 0 3mm;
    font-size: ${baseFont};
    line-height: 1.38;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .center { text-align: center; }
  .gym { font-size: ${titleFont}; font-weight: 700; margin-bottom: 1mm; }
  .roll-tag {
    display: inline-block;
    border: 1px solid #000;
    padding: 0 2mm;
    font-size: ${mutedFont};
    font-weight: 700;
    margin-top: 1mm;
  }
  .muted { font-size: ${mutedFont}; color: #222; }
  .meta-row { display: flex; justify-content: space-between; gap: 2mm; font-size: ${mutedFont}; padding: 0.3mm 0; }
  .mono { font-family: "JetBrains Mono", ui-monospace, monospace; direction: ltr; unicode-bidi: isolate; font-weight: 700; }
  .hr { border-top: 1px dashed #000; margin: 2mm 0; }
  .hr-solid { border-top: 1.5px solid #000; margin: 2mm 0; }
  table { width: 100%; border-collapse: collapse; font-size: ${isNarrow ? '7.8pt' : '8.8pt'}; }
  th, td { padding: 1mm 0; vertical-align: top; }
  th { border-bottom: 1px solid #000; font-weight: 700; text-align: right; font-size: ${mutedFont}; }
  .item-name { font-weight: 600; word-break: break-word; }
  .item-sub td { padding-top: 0; padding-bottom: 1.4mm; font-size: ${mutedFont}; border-bottom: 1px dotted #999; font-variant-numeric: tabular-nums; }
  .kind { font-size: ${isNarrow ? '6.6pt' : '7.4pt'}; font-weight: 500; color: #333; }
  .num { text-align: left; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .qty, .unit { text-align: center; }
  .totals div { display: flex; justify-content: space-between; gap: 2mm; padding: 0.5mm 0; font-variant-numeric: tabular-nums; }
  .disc { font-size: ${mutedFont}; }
  .grand {
    font-size: ${grandFont};
    font-weight: 700;
    border-top: 1.5px solid #000;
    border-bottom: 1.5px solid #000;
    margin: 1.5mm 0;
    padding: 1.4mm 0;
  }
  .barcode-wrap { text-align: center; margin-top: 2mm; }
  .barcode-wrap svg { display: block; width: 100%; height: ${barcodeHeight}; }
  .barcode-code { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: ${isNarrow ? '6.8pt' : '7.6pt'}; font-weight: 700; letter-spacing: 0.08em; margin-top: 0.6mm; direction: ltr; }
</style>
</head>
<body>
  <div class="center">
    <div class="gym">${escapeHtml(settings.gym_name)}</div>
    <div class="muted">${escapeHtml(settings.gym_address)} | <span class="mono">${escapeHtml(settings.gym_phone)}</span></div>
    <div class="roll-tag">وصل حراري ${paperWidthMm} مم</div>
  </div>
  <div class="hr"></div>
  <div class="meta-row"><span>فاتورة رقم:</span><span class="mono">${escapeHtml(invoice.number)}</span></div>
  <div class="meta-row"><span>التاريخ:</span><span class="mono">${escapeHtml(invoice.created_at)}</span></div>
  <div class="meta-row"><span>العميل:</span><strong>${escapeHtml(invoice.member_name || 'زبون عابر')}</strong></div>
  <div class="meta-row"><span>الموظف:</span><span>${escapeHtml(invoice.user_name ?? '')}</span></div>
  <div class="meta-row"><span>طريقة الدفع:</span><span>${escapeHtml(paymentLabel)}</span></div>
  <div class="hr-solid"></div>
  <table>
    ${
      isNarrow
        ? `<thead><tr><th>البيان</th><th class="num">الإجمالي</th></tr></thead>`
        : `<thead><tr><th>البيان</th><th class="qty">كمية</th><th class="unit">السعر</th><th class="num">الإجمالي</th></tr></thead>`
    }
    <tbody>${rows}</tbody>
  </table>
  <div class="hr"></div>
  <div class="totals">
    <div><span>المجموع الفرعي</span><span>${invoice.subtotal.toLocaleString('en-US')} دج</span></div>
    ${
      hasTargetedDiscounts
        ? `
    ${dProducts > 0 ? `<div class="disc"><span>تخفيض المنتجات</span><span>- ${dProducts.toLocaleString('en-US')} دج</span></div>` : ''}
    ${dSessions > 0 ? `<div class="disc"><span>تخفيض الحصص/البطاقات</span><span>- ${dSessions.toLocaleString('en-US')} دج</span></div>` : ''}
    ${dServices > 0 ? `<div class="disc"><span>تخفيض الخدمات/الاشتراك</span><span>- ${dServices.toLocaleString('en-US')} دج</span></div>` : ''}`
        : invoice.discount_amount > 0
          ? `<div class="disc"><span>إجمالي الخصم</span><span>- ${invoice.discount_amount.toLocaleString('en-US')} دج</span></div>`
          : ''
    }
    ${invoice.points_redeemed > 0 ? `<div class="disc"><span>استبدال نقاط الوفاء</span><span>${invoice.points_redeemed} نقطة</span></div>` : ''}
    <div class="grand"><span>الإجمالي المطلوب</span><span>${invoice.total.toLocaleString('en-US')} دج</span></div>
    <div><span>المدفوع</span><span>${invoice.paid_amount.toLocaleString('en-US')} دج</span></div>
    ${invoice.credit_amount > 0 ? `<div><span>متبقي (كريدي)</span><span>${invoice.credit_amount.toLocaleString('en-US')} دج</span></div>` : ''}
    ${invoice.points_earned > 0 ? `<div class="disc"><span>نقاط مكتسبة</span><span>+ ${invoice.points_earned} نقطة</span></div>` : ''}
  </div>
  <div class="hr"></div>
  <div class="barcode-wrap">
    ${barcodeSvg}
    <div class="barcode-code">${escapeHtml(invoice.number)}</div>
  </div>
  <div class="hr"></div>
  <div class="center muted">${escapeHtml(settings.receipt_footer)}</div>
</body>
</html>`;
}

