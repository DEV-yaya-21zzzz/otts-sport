import type { Member } from '../../shared/types';

const CONNECTING_LEFT = new Set([
  'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'ي', 'ئ', 'ـ',
]);
const ARABIC_LETTER = /[\u0621-\u064A]/;

export function applyArabicKashida(text: string, enabled: boolean): string {
  const trimmed = (text || '').trim();
  if (!trimmed) return '—';
  if (!enabled || trimmed.includes('ـ')) return trimmed;

  return trimmed
    .split(/\s+/)
    .map((word) => {
      const chars = Array.from(word);
      if (chars.length < 3) return word;
      for (let i = chars.length - 2; i >= 1; i--) {
        if (CONNECTING_LEFT.has(chars[i]) && ARABIC_LETTER.test(chars[i + 1])) {
          if (chars[i] === 'ل' && 'اأإآ'.includes(chars[i + 1])) continue;
          chars.splice(i + 1, 0, 'ـ', 'ـ');
          break;
        }
      }
      return chars.join('');
    })
    .join(' ');
}

export function splitMemberName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '—', lastName: '—' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '—' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export function resolvePlanHeader(member: Member, override?: string): string {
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

export function computeDaysRemaining(member: Member): number {
  const endsOn = member.active_sub?.ends_on;
  if (!endsOn) return 0;
  const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${endsOn.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(endMs)) return 0;
  return Math.max(0, Math.round((endMs - todayMs) / 86400000));
}

export function formatDaysLabel(n: number): string {
  const num = Math.max(0, Math.round(Number(n) || 0));
  if (num === 0) return 'منتهي (0)';
  if (num === 1) return 'يوم واحد';
  if (num === 2) return 'يومان';
  if (num >= 3 && num <= 10) return `${num} أيام`;
  return `${num} يوم`;
}

export function deriveCardSerial(member: Member): string {
  const raw = member.code.replace(/^OTTS-/i, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return `SN-${raw.slice(0, 6) || String(member.id).padStart(6, '0')}`;
}

export function formatMemberNumber(member: Member): string {
  return `#${String(member.id).padStart(4, '0')}`;
}

// Dependency-free Code 128B encoder matching the user's exact CR80 card template
const CODE128_PATTERNS = [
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

function encodeCode128B(text: string): { bars: Array<{ isBar: boolean; width: number }>; totalWidth: number } {
  const clean = (text || 'OTTS-0001').replace(/[^\x20-\x7E]/g, '').trim() || 'OTTS-0001';
  const startCode = 104;
  let checksum = startCode;
  const codes = [startCode];

  for (let i = 0; i < clean.length; i++) {
    const val = clean.charCodeAt(i) - 32;
    if (val >= 0 && val <= 94) {
      codes.push(val);
      checksum += val * (i + 1);
    }
  }
  codes.push(checksum % 103);
  codes.push(106);

  const bars: Array<{ isBar: boolean; width: number }> = [];
  let totalWidth = 0;
  for (const code of codes) {
    const pat = CODE128_PATTERNS[code];
    for (let j = 0; j < pat.length; j++) {
      const w = parseInt(pat[j], 10);
      bars.push({ isBar: j % 2 === 0, width: w });
      totalWidth += w;
    }
  }
  return { bars, totalWidth };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function exportMemberCardPng(
  member: Member,
  options: { theme: 'dark' | 'light'; tierLabel?: string; kashida?: boolean }
): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1027;
  canvas.height = 648;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  const isWhite = options.theme === 'light';
  const kashida = options.kashida ?? true;

  const palette = isWhite
    ? {
        bg: '#FFFFFF',
        gridLine: 'rgba(17,18,21,0.03)',
        textPrimary: '#111215',
        textLabel: '#52525B',
        cellBg: '#F6F7F9',
        cellBorder: '#E4E4E7',
        badgeFill: '#18181B',
        badgeCheck: '#FFFFFF',
        chipBg: '#F4F4F5',
        chipStroke: '#A1A1AA',
        outerBorder: '#D4D4D8',
      }
    : {
        bg: '#121316',
        gridLine: 'rgba(255,255,255,0.025)',
        textPrimary: '#F9FAFB',
        textLabel: '#9CA3AF',
        cellBg: '#181A1F',
        cellBorder: 'rgba(255,255,255,0.11)',
        badgeFill: '#E4E4E7',
        badgeCheck: '#111215',
        chipBg: '#27272A',
        chipStroke: '#71717A',
        outerBorder: 'rgba(255,255,255,0.16)',
      };

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  roundRect(ctx, 0, 0, W, H, 34);
  ctx.clip();

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = palette.gridLine;
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  const displayTitle = applyArabicKashida(resolvePlanHeader(member, options.tierLabel), kashida);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = '700 48px "Amiri", "Rubik", serif';
  ctx.fillText(displayTitle, W - 44, 86);

  const titleW = ctx.measureText(displayTitle).width;
  const badgeX = W - 44 - titleW - 28;
  const badgeY = 70;
  ctx.beginPath();
  ctx.arc(badgeX, badgeY, 16, 0, Math.PI * 2);
  ctx.fillStyle = palette.badgeFill;
  ctx.fill();
  ctx.strokeStyle = palette.badgeCheck;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(badgeX - 6, badgeY + 1);
  ctx.lineTo(badgeX - 1.5, badgeY + 5.5);
  ctx.lineTo(badgeX + 7, badgeY - 5.5);
  ctx.stroke();

  roundRect(ctx, 44, 44, 66, 46, 9);
  ctx.fillStyle = palette.chipBg;
  ctx.fill();
  ctx.strokeStyle = palette.chipStroke;
  ctx.lineWidth = 2;
  ctx.stroke();

  const padX = 44;
  const gap = 18;
  const row1Y = 140;
  const row1H = 112;
  const halfW = (W - padX * 2 - gap) / 2;

  const drawCell = (
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    mode: 'ar' | 'mono',
    valSize: number
  ) => {
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = palette.cellBg;
    ctx.fill();
    ctx.strokeStyle = palette.cellBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = palette.textLabel;
    ctx.font = '600 18px "IBM Plex Sans Arabic", "Rubik", sans-serif';
    ctx.fillText(label, x + w - 18, y + 34);

    ctx.fillStyle = palette.textPrimary;
    if (mode === 'mono') {
      ctx.direction = 'ltr';
      ctx.textAlign = 'right';
      ctx.font = `700 ${valSize}px "JetBrains Mono", monospace`;
    } else {
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.font = `700 ${valSize}px "Amiri", "Rubik", serif`;
    }
    ctx.fillText(value, x + w - 18, y + h - 20);
  };

  const { firstName, lastName } = splitMemberName(member.full_name);
  drawCell(padX + halfW + gap, row1Y, halfW, row1H, 'الاسم', applyArabicKashida(firstName, kashida), 'ar', 38);
  drawCell(padX, row1Y, halfW, row1H, 'اللقب', applyArabicKashida(lastName, kashida), 'ar', 38);

  const row2Y = 272;
  const row2H = 104;
  const colGap = 14;
  const totalInnerW = W - padX * 2 - colGap * 3;
  const colWeights = [1.05, 0.82, 1.28, 0.85];
  const weightSum = colWeights.reduce((a, b) => a + b, 0);
  const metaItems: Array<{ label: string; val: string; mode: 'ar' | 'mono'; size: number }> = [
    { label: 'الرقم التسلسلي', val: deriveCardSerial(member), mode: 'mono', size: 21 },
    { label: 'رقم المشترك', val: formatMemberNumber(member), mode: 'mono', size: 21 },
    { label: 'رقم الهاتف', val: member.phone || '—', mode: 'mono', size: 21 },
    { label: 'أيام الاشتراك', val: formatDaysLabel(computeDaysRemaining(member)), mode: 'ar', size: 28 },
  ];

  let cursorRight = W - padX;
  metaItems.forEach((item, idx) => {
    const cw = (totalInnerW * colWeights[idx]) / weightSum;
    const x = cursorRight - cw;
    drawCell(x, row2Y, cw, row2H, item.label, item.val, item.mode, item.size);
    cursorRight = x - colGap;
  });

  const stripY = 418;
  const stripH = 184;
  roundRect(ctx, padX, stripY, W - padX * 2, stripH, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (isWhite) {
    ctx.strokeStyle = '#D4D4D8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const payload = member.code.toUpperCase();
  const { bars, totalWidth } = encodeCode128B(payload);
  const bcPadX = 36;
  const bcAvailW = W - padX * 2 - bcPadX * 2;
  const unitW = bcAvailW / totalWidth;
  let bx = padX + bcPadX;
  ctx.fillStyle = '#111215';
  for (const b of bars) {
    if (b.isBar) {
      ctx.fillRect(bx, stripY + 18, Math.max(1, b.width * unitW), 116);
    }
    bx += b.width * unitW;
  }

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111215';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText(payload, W / 2, stripY + 164);

  roundRect(ctx, 1, 1, W - 2, H - 2, 34);
  ctx.strokeStyle = palette.outerBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const link = document.createElement('a');
  link.download = `gym-card-${isWhite ? 'white' : 'dark'}-${payload}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
