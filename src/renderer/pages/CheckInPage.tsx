import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  Sparkles,
  SunMedium,
  Moon,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { AppSettings, CheckInResult, Member, User, Visit } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { RenewModal } from '../components/RenewModal';
import { ActionDialog } from '../components/ui/corbel-primitives';
import {
  applyArabicKashida,
  computeDaysRemaining,
  deriveCardSerial,
  formatDaysLabel,
  formatMemberNumber,
  resolvePlanHeader,
  splitMemberName,
} from '../utils/cardCanvas';
import { encodeCode128Bars, playStatusTone } from '../utils/gymStore';
import { formatTime } from '../utils/format';

interface CheckInPageProps {
  user: User;
  settings: AppSettings;
  cardThemeDefault?: 'dark' | 'light';
  onDataChanged: () => void;
  toast: (text: string) => void;
}

export function CheckInPage({
  user,
  settings,
  cardThemeDefault = 'dark',
  onDataChanged,
  toast,
}: CheckInPageProps) {
  const { isRtl } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);

  const [code, setCode] = useState('');
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [cardTheme, setCardTheme] = useState<'dark' | 'light'>(cardThemeDefault);
  const [recentVisits, setRecentVisits] = useState<Visit[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [voidVisitId, setVoidVisitId] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);

  const loadMeta = useCallback(async () => {
    const [visits, memberList] = await Promise.all([
      window.api.checkin.listRecent(10).catch(() => []),
      window.api.members.list({ status: 'all' }).catch(() => []),
    ]);
    setRecentVisits(visits);
    setMembers(memberList);
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const refocusScanner = useCallback(() => {
    if (renewMember || voidVisitId !== null) return;
    window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
  }, [renewMember, voidVisitId]);

  useEffect(() => {
    const t = window.setTimeout(() => refocusScanner(), 80);
    return () => window.clearTimeout(t);
  }, [refocusScanner]);

  const handleScan = useCallback(
    async (rawCode: string) => {
      const cleaned = rawCode.trim();
      if (!cleaned || scanning) return;
      setScanning(true);
      try {
        const res = await window.api.checkin.scan(cleaned);
        setCode('');
        // Flip smoothly: if already flipped, briefly settle then re-flip with fresh data
        if (flipped) {
          setFlipped(false);
          setResult(res);
          window.setTimeout(() => setFlipped(true), 120);
        } else {
          setResult(res);
          window.setTimeout(() => setFlipped(true), 40);
        }

        if (res.status === 'allowed') playStatusTone('allowed');
        else if (res.status === 'warning' || res.status === 'duplicate') playStatusTone('warning');
        else playStatusTone('denied');

        await loadMeta();
        onDataChanged();
      } finally {
        setScanning(false);
        refocusScanner();
      }
    },
    [scanning, flipped, loadMeta, onDataChanged, refocusScanner]
  );

  const handleResetCard = () => {
    setFlipped(false);
    setCode('');
    window.setTimeout(() => setResult(null), 320);
    refocusScanner();
  };

  const handleConfirmVoid = async (reason: string) => {
    if (voidVisitId === null) return;
    await window.api.checkin.voidVisit(voidVisitId, reason);
    setVoidVisitId(null);
    toast(isRtl ? 'تم إلغاء الحصة وإرجاعها للمشترك' : 'Visit voided and session restored');
    await loadMeta();
    onDataChanged();
    refocusScanner();
  };

  const statusMeta = useMemo(() => {
    if (!result) return null;
    switch (result.status) {
      case 'allowed':
        return {
          label: isRtl ? 'دخول مقبول' : 'Allowed',
          ring: 'ring-2 ring-emerald-500/80',
          badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
          text: 'text-[var(--cb-up)]',
          icon: CheckCircle2,
        };
      case 'warning':
        return {
          label: isRtl ? 'مقبول · رصيد منخفض' : 'Low Sessions',
          ring: 'ring-2 ring-amber-500/85',
          badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
          text: 'text-[var(--cb-warn)]',
          icon: AlertTriangle,
        };
      case 'duplicate':
        return {
          label: isRtl ? 'مسح مكرر' : 'Duplicate Scan',
          ring: 'ring-2 ring-amber-500/70',
          badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
          text: 'text-[var(--cb-warn)]',
          icon: Clock,
        };
      case 'denied_frozen':
        return {
          label: isRtl ? 'اشتراك مُجمّد' : 'Frozen Plan',
          ring: 'ring-2 ring-sky-500/80',
          badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40',
          text: 'text-sky-600 dark:text-sky-400',
          icon: PauseCircle,
        };
      default:
        return {
          label:
            result.status === 'denied_expired'
              ? isRtl
                ? 'اشتراك منتهي'
                : 'Expired'
              : result.status === 'denied_daily_limit'
                ? isRtl
                  ? 'تجاوز الحد اليومي'
                  : 'Daily Limit'
                : isRtl
                  ? 'بطاقة غير معروفة'
                  : 'Unknown Card',
          ring: 'ring-2 ring-red-500/80',
          badge: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40',
          text: 'text-[var(--cb-down)]',
          icon: XCircle,
        };
    }
  }, [result, isRtl]);

  const cardMember = result?.member ?? null;
  const sub = result?.subscription ?? cardMember?.active_sub ?? null;
  const { firstName, lastName } = splitMemberName(cardMember?.full_name || '');
  const barcodeData = useMemo(
    () => encodeCode128Bars(cardMember?.code || 'OTTS-READY'),
    [cardMember?.code]
  );

  const isCardDark = cardTheme === 'dark';
  const cardBg = isCardDark ? 'bg-[#121316] text-[#f9fafb]' : 'bg-white text-[#111215]';
  const cellClass = isCardDark
    ? 'bg-[#181a1f] border border-white/10'
    : 'bg-[#f6f7f9] border border-[#e4e4e7]';
  const labelClass = isCardDark ? 'text-[#9ca3af]' : 'text-[#52525b]';

  // 8 empty-by-default detail slots below the scanner
  const infoFields: Array<{ label: string; value: string; mono?: boolean; tone?: string }> = [
    {
      label: isRtl ? 'الاسم الكامل' : 'Full Name',
      value: cardMember ? cardMember.full_name : '—',
    },
    {
      label: isRtl ? 'رمز البطاقة' : 'Card Code',
      value: cardMember ? cardMember.code : '—',
      mono: true,
    },
    {
      label: isRtl ? 'نوع الاشتراك' : 'Plan',
      value: sub ? sub.plan_name : result && cardMember ? (isRtl ? 'لا يوجد اشتراك نشط' : 'No active plan') : '—',
    },
    {
      label: isRtl ? 'الحصص المتبقية' : 'Sessions Left',
      value: sub
        ? sub.sessions_remaining === null
          ? isRtl
            ? 'مفتوح (∞)'
            : 'Unlimited (∞)'
          : `${sub.sessions_remaining} / ${sub.sessions_total}`
        : '—',
      mono: true,
      tone:
        sub && sub.sessions_remaining !== null && sub.sessions_remaining <= settings.warning_sessions_threshold
          ? 'text-[var(--cb-warn)]'
          : undefined,
    },
    {
      label: isRtl ? 'تاريخ الانتهاء' : 'Expires On',
      value: sub ? sub.ends_on : '—',
      mono: true,
    },
    {
      label: isRtl ? 'حالة الدخول' : 'Check-in Status',
      value: statusMeta ? statusMeta.label : '—',
      tone: statusMeta?.text,
    },
    {
      label: isRtl ? 'وقت المسح' : 'Scan Time',
      value: result ? formatTime(result.timestamp) : '—',
      mono: true,
    },
    {
      label: isRtl ? 'الحد اليومي' : 'Daily Limit',
      value: sub
        ? sub.max_sessions_per_day
          ? isRtl
            ? `${sub.sessions_today} من ${sub.max_sessions_per_day} اليوم`
            : `${sub.sessions_today} / ${sub.max_sessions_per_day} today`
          : isRtl
            ? 'غير محدود'
            : 'Unlimited'
        : '—',
    },
  ];

  const StatusIcon = statusMeta?.icon;

  return (
    <div className="space-y-5">
      {/* Main Check-in Stage: Centered 3D CR80 Card -> Scanner -> 8 Empty/Filled Fields */}
      <section className="cb-pane relative overflow-hidden px-4 py-6 sm:px-8 sm:py-8">
        {/* Subtle top controls bar inside stage */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]">
              <ScanBarcode className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[var(--cb-text)]">
                {isRtl ? 'بوابة مسح بطاقات الاشتراكات' : 'Subscription Card Check-in Gate'}
              </h2>
              <p className="cb-faint text-xs">
                {isRtl
                  ? 'البطاقة فارغة في وضع الانتظار — تنقلب تلقائياً وتُملأ عند تمرير الباركود'
                  : 'Card sits idle — flips in 3D and fills automatically on barcode scan'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCardTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="cb-btn cb-btn-sm"
            >
              {cardTheme === 'dark' ? <SunMedium className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {cardTheme === 'dark'
                ? isRtl
                  ? 'بطاقة بيضاء'
                  : 'White Card'
                : isRtl
                  ? 'بطاقة داكنة'
                  : 'Dark Card'}
            </button>
            {result && (
              <button
                type="button"
                onClick={handleResetCard}
                className="cb-btn cb-btn-sm"
              >
                <RotateCcw className="h-4 w-4" />
                {isRtl ? 'تفريغ للمسح التالي' : 'Clear Card'}
              </button>
            )}
          </div>
        </div>

        {/* 1) Centerpiece 3D Flippable CR80 Card (85.6 × 53.98 ratio) */}
        <div className="mx-auto flex flex-col items-center">
          <div
            className="card-3d-scene aspect-[85.6/53.98] w-full max-w-[460px] cursor-pointer select-none"
            onClick={() => {
              if (result) setFlipped((v) => !v);
            }}
            title={
              result
                ? isRtl
                  ? 'اضغط لقلب البطاقة'
                  : 'Click to flip card'
                : isRtl
                  ? 'امسح البطاقة لتعبئة البيانات'
                  : 'Scan a card to populate'
            }
          >
            <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
              {/* FRONT FACE — Blank / Idle Ready Card */}
              <div
                className={`card-3d-face ${cardBg} border border-[var(--cb-line-2)] shadow-[0_22px_50px_-20px_rgba(0,0,0,0.45)]`}
              >
                <div className={`absolute inset-0 ${isCardDark ? 'card-3d-grid' : 'card-3d-grid-light'}`} />
                <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-6">
                  {/* Top Row: Gym Name + Metallic EMV Chip */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-extrabold ${
                          isCardDark ? 'bg-white/10 text-white' : 'bg-black/5 text-zinc-900'
                        }`}
                      >
                        O
                      </span>
                      <div>
                        <div className="text-xs font-bold tracking-wide">{settings.gym_name}</div>
                        <div className={`text-[10px] ${labelClass}`}>
                          {isRtl ? 'نموذج بطاقة CR80' : 'CR80 Card Ready'}
                        </div>
                      </div>
                    </div>
                    <svg className="h-6 w-8 opacity-80" viewBox="0 0 36 26" fill="none" aria-hidden="true">
                      <rect
                        x="0.75"
                        y="0.75"
                        width="34.5"
                        height="24.5"
                        rx="4.5"
                        fill={isCardDark ? '#27272a' : '#f4f4f5'}
                        stroke={isCardDark ? '#71717a' : '#a1a1aa'}
                        strokeWidth="1"
                      />
                      <path
                        d="M12 1V25M24 1V25M1 9H12M24 9H35M1 17H12M24 17H35"
                        stroke={isCardDark ? '#52525b' : '#d4d4d8'}
                        strokeWidth="1"
                      />
                    </svg>
                  </div>

                  {/* Center Idle Prompt */}
                  <div className="my-auto flex flex-col items-center gap-2 text-center">
                    <div
                      className={`grid h-12 w-12 place-items-center rounded-2xl border border-dashed ${
                        isCardDark
                          ? 'border-white/25 bg-white/5 text-white/80'
                          : 'border-zinc-300 bg-zinc-50 text-zinc-500'
                      }`}
                    >
                      <ScanBarcode className="h-6 w-6" strokeWidth={1.6} />
                    </div>
                    <div className="text-sm font-bold">
                      {isRtl ? 'بطاقة فارغة — بانتظار المسح' : 'Blank Card — Ready to Scan'}
                    </div>
                    <div className={`text-xs ${labelClass}`}>
                      {isRtl
                        ? 'مرّر بطاقة المشترك على قارئ الباركود بالأسفل'
                        : 'Swipe a member card on the barcode scanner below'}
                    </div>
                  </div>

                  {/* Blank placeholder strip */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className={`${cellClass} h-7 rounded-lg opacity-50`} />
                    <div className={`${cellClass} h-7 rounded-lg opacity-50`} />
                  </div>
                </div>
              </div>

              {/* BACK FACE — Populated CR80 Bank-Card Edition Revealed on Flip! */}
              <div
                className={`card-3d-face card-3d-back ${cardBg} border ${
                  isCardDark ? 'border-white/15' : 'border-zinc-300'
                } shadow-[0_24px_55px_-20px_rgba(0,0,0,0.5)] ${statusMeta?.ring ?? ''}`}
              >
                <div className={`absolute inset-0 ${isCardDark ? 'card-3d-grid' : 'card-3d-grid-light'}`} />
                <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-5">
                  {/* Card Header: Plan Title + Verified Badge + EMV Chip */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="truncate text-base font-extrabold sm:text-lg"
                        style={{ fontFamily: '"Amiri", "Rubik", serif' }}
                      >
                        {cardMember
                          ? applyArabicKashida(resolvePlanHeader(cardMember), true)
                          : isRtl
                            ? 'بطاقة غير معروفة'
                            : 'Unknown Card'}
                      </span>
                      {cardMember && (
                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path
                            d="M12 2L14.6 4.1L17.9 3.7L18.9 6.9L21.7 8.7L20.8 11.9L22 15L19.4 17.1L19 20.4L15.7 20.8L13.5 23.2L10.5 21.8L7.3 22.8L5.5 20L2.3 19.1L2.7 15.8L0.6 13.2L2.5 10.5L2.1 7.2L5.3 6.2L7.1 3.4L10.3 4.3L12 2Z"
                            fill={isCardDark ? '#e4e4e7' : '#18181b'}
                          />
                          <path
                            d="M8.5 12.3L10.8 14.6L15.8 9.4"
                            stroke={isCardDark ? '#111215' : '#ffffff'}
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {statusMeta && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusMeta.badge}`}
                        >
                          {statusMeta.label}
                        </span>
                      )}
                      <svg className="h-5 w-7 opacity-85" viewBox="0 0 36 26" fill="none" aria-hidden="true">
                        <rect
                          x="0.75"
                          y="0.75"
                          width="34.5"
                          height="24.5"
                          rx="4.5"
                          fill={isCardDark ? '#27272a' : '#f4f4f5'}
                          stroke={isCardDark ? '#71717a' : '#a1a1aa'}
                          strokeWidth="1"
                        />
                        <path
                          d="M12 1V25M24 1V25M1 9H12M24 9H35M1 17H12M24 17H35"
                          stroke={isCardDark ? '#52525b' : '#d4d4d8'}
                          strokeWidth="1"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* 2-col Name Grid + 4-col Meta Grid (Matching exact CR80 bank-card edition) */}
                  <div className="my-auto space-y-2 py-1">
                    <div className="grid grid-cols-2 gap-2">
                      <div className={`${cellClass} rounded-lg px-2.5 py-1.5`}>
                        <div className={`text-[10px] font-semibold ${labelClass}`}>
                          {isRtl ? 'الاسم' : 'First Name'}
                        </div>
                        <div
                          className="truncate text-sm font-bold sm:text-base"
                          style={{ fontFamily: '"Amiri", "Rubik", serif' }}
                        >
                          {cardMember ? applyArabicKashida(firstName, true) : '—'}
                        </div>
                      </div>
                      <div className={`${cellClass} rounded-lg px-2.5 py-1.5`}>
                        <div className={`text-[10px] font-semibold ${labelClass}`}>
                          {isRtl ? 'اللقب' : 'Last Name'}
                        </div>
                        <div
                          className="truncate text-sm font-bold sm:text-base"
                          style={{ fontFamily: '"Amiri", "Rubik", serif' }}
                        >
                          {cardMember ? applyArabicKashida(lastName, true) : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      <div className={`${cellClass} rounded-lg px-2 py-1.5`}>
                        <div className={`truncate text-[9px] font-semibold ${labelClass}`}>
                          {isRtl ? 'التسلسلي' : 'Serial'}
                        </div>
                        <div className="truncate font-mono text-[10px] font-bold" dir="ltr">
                          {cardMember ? deriveCardSerial(cardMember) : '—'}
                        </div>
                      </div>
                      <div className={`${cellClass} rounded-lg px-2 py-1.5`}>
                        <div className={`truncate text-[9px] font-semibold ${labelClass}`}>
                          {isRtl ? 'المشترك' : 'ID'}
                        </div>
                        <div className="truncate font-mono text-[10px] font-bold" dir="ltr">
                          {cardMember ? formatMemberNumber(cardMember) : '—'}
                        </div>
                      </div>
                      <div className={`${cellClass} rounded-lg px-2 py-1.5`}>
                        <div className={`truncate text-[9px] font-semibold ${labelClass}`}>
                          {isRtl ? 'الهاتف' : 'Phone'}
                        </div>
                        <div className="truncate font-mono text-[10px] font-bold" dir="ltr">
                          {cardMember?.phone || '—'}
                        </div>
                      </div>
                      <div className={`${cellClass} rounded-lg px-2 py-1.5`}>
                        <div className={`truncate text-[9px] font-semibold ${labelClass}`}>
                          {isRtl ? 'الأيام' : 'Days'}
                        </div>
                        <div className="truncate text-[10px] font-bold">
                          {cardMember ? formatDaysLabel(computeDaysRemaining(cardMember)) : '—'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Full-width white Code128 barcode strip */}
                  <div className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-center">
                    <svg
                      viewBox={`0 0 ${barcodeData.total} 28`}
                      preserveAspectRatio="none"
                      className="block h-7 w-full"
                      aria-hidden="true"
                    >
                      {barcodeData.bars.map((b, i) => (
                        <rect key={i} x={b.x} y={0} width={b.w} height={28} fill="#111215" />
                      ))}
                    </svg>
                    <div
                      className="mt-0.5 font-mono text-[10px] font-bold tracking-[0.2em] text-zinc-900"
                      dir="ltr"
                    >
                      {cardMember ? cardMember.code.toUpperCase() : 'UNKNOWN'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2) Always-Focused Barcode Scanner Input Bar directly beneath the 3D Card */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleScan(code);
            }}
            className="mt-6 w-full max-w-2xl"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <ScanBarcode
                  className={`pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--cb-primary)] ${
                    isRtl ? 'right-3.5' : 'left-3.5'
                  }`}
                />
                <input
                  ref={inputRef}
                  type="text"
                  data-scanner-input="true"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={
                    isRtl
                      ? 'امسح باركود البطاقة هنا أو اكتب الرمز واضغط Enter...'
                      : 'Scan card barcode here or type code & press Enter...'
                  }
                  autoFocus
                  className={`cb-input h-12 text-sm font-semibold shadow-sm ${
                    isRtl ? 'pr-11 pl-4' : 'pl-11 pr-4'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={scanning || !code.trim()}
                className="cb-btn cb-btn-sport h-12 px-7 text-sm font-bold"
              >
                <UserCheck className="h-4 w-4" />
                {isRtl ? 'مسح وتسجيل' : 'Scan & Check-in'}
              </button>
            </div>
          </form>

          {/* Status Feedback Banner */}
          {result && statusMeta && StatusIcon && (
            <div
              className={`mt-4 flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${statusMeta.badge}`}
            >
              <div className="flex items-center gap-2.5">
                <StatusIcon className="h-5 w-5 shrink-0" />
                <span>{result.message}</span>
              </div>
              <div className="flex items-center gap-2">
                {result.member && (result.status === 'denied_expired' || result.status === 'warning') && (
                  <button
                    type="button"
                    onClick={() => setRenewMember(result.member!)}
                    className="cb-btn cb-btn-sport h-8 px-3 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {isRtl ? 'تجديد الاشتراك' : 'Renew'}
                  </button>
                )}
                {user.role === 'admin' && result.visit_id && (
                  <button
                    type="button"
                    onClick={() => setVoidVisitId(result.visit_id!)}
                    className="cb-btn h-8 px-3 text-xs text-[var(--cb-down)]"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {isRtl ? 'إبطال' : 'Void'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Quick Member Test Chips (only when members exist, for fast reception lookup) */}
          {members.length > 0 && (
            <div className="mt-4 flex w-full max-w-2xl flex-wrap items-center justify-center gap-1.5">
              <span className="cb-faint inline-flex items-center gap-1 text-xs font-medium">
                <Sparkles className="h-3.5 w-3.5" />
                {isRtl ? 'مسح سريع:' : 'Quick scan:'}
              </span>
              {members.slice(0, 6).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleScan(m.code)}
                  className="rounded-full border border-[var(--cb-line-2)] bg-[var(--cb-surface-2)] px-3 py-1 text-xs font-semibold text-[var(--cb-text)] transition hover:border-[var(--cb-primary)] hover:text-[var(--cb-primary)]"
                >
                  {m.full_name}
                </button>
              ))}
            </div>
          )}

          {/* 3) 8 Empty/Dynamic Member Info Slots beneath the Scanner */}
          <div className="mt-6 grid w-full max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
            {infoFields.map((field) => (
              <div
                key={field.label}
                className={`rounded-xl border px-4 py-3.5 transition-colors duration-300 ${
                  result
                    ? 'border-[var(--cb-primary)]/30 bg-[var(--cb-surface)]'
                    : 'border-dashed border-[var(--cb-line-2)] bg-[var(--cb-surface-2)]/70'
                }`}
              >
                <div className="cb-faint text-xs font-semibold">{field.label}</div>
                <div
                  className={`mt-1 truncate text-sm font-bold sm:text-base ${
                    field.mono ? 'font-mono tabular-nums' : ''
                  } ${field.tone ?? 'text-[var(--cb-text)]'}`}
                  dir={field.mono ? 'ltr' : undefined}
                >
                  {field.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Compact Recent Scans Log */}
      <section className="cb-pane overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-5 py-3.5">
          <h3 className="text-sm font-bold text-[var(--cb-text)]">
            {isRtl ? 'آخر عمليات المسح اليوم' : 'Recent Scans Today'}
          </h3>
          <span className="cb-faint text-xs font-medium tabular-nums">
            {recentVisits.length} {isRtl ? 'سجل' : 'records'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-[var(--cb-surface-2)] text-xs font-semibold cb-muted">
              <tr>
                <th className="px-4 py-2.5 text-start">{isRtl ? 'الوقت' : 'Time'}</th>
                <th className="px-4 py-2.5 text-start">{isRtl ? 'المشترك' : 'Member'}</th>
                <th className="px-4 py-2.5 text-start">{isRtl ? 'رمز البطاقة' : 'Card Code'}</th>
                <th className="px-4 py-2.5 text-start">{isRtl ? 'الاشتراك' : 'Plan'}</th>
                <th className="px-4 py-2.5 text-start">{isRtl ? 'الحالة' : 'Status'}</th>
                {user.role === 'admin' && (
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'إجراء' : 'Action'}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cb-line)]">
              {recentVisits.map((v) => (
                <tr key={v.id} className={`cb-row ${v.voided ? 'opacity-50 line-through' : ''}`}>
                  <td className="px-4 py-2.5 font-mono text-xs tabular-nums">
                    <span dir="ltr">{formatTime(v.checked_in_at)}</span>
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-[var(--cb-text)]">{v.member_name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs cb-muted">
                    <span dir="ltr">{v.member_code || '—'}</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs cb-muted">{v.plan_name}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold">
                    {v.voided ? (
                      <span className="text-[var(--cb-down)]">{isRtl ? 'مبطل' : 'Voided'}</span>
                    ) : (
                      <span className="text-[var(--cb-up)]">{isRtl ? 'مسجل' : 'Active'}</span>
                    )}
                  </td>
                  {user.role === 'admin' && (
                    <td className="px-4 py-2.5">
                      {!v.voided && (
                        <button
                          type="button"
                          onClick={() => setVoidVisitId(v.id)}
                          className="text-xs font-semibold text-[var(--cb-down)] hover:underline"
                        >
                          {isRtl ? 'إبطال' : 'Void'}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {recentVisits.length === 0 && (
                <tr>
                  <td colSpan={6} className="cb-muted px-4 py-8 text-center text-sm">
                    {isRtl
                      ? 'لا توجد عمليات مسح مسجلة بعد — مرّر بطاقة مشترك لتجربة الانقلاب ثلاثي الأبعاد'
                      : 'No scans yet — swipe a member card to see the 3D flip in action'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {renewMember && (
        <RenewModal
          member={renewMember}
          settings={settings}
          onClose={() => {
            setRenewMember(null);
            refocusScanner();
          }}
          onRenewed={() => {
            setRenewMember(null);
            toast(isRtl ? 'تم تجديد الاشتراك بنجاح' : 'Subscription renewed');
            handleResetCard();
            loadMeta();
            onDataChanged();
          }}
        />
      )}

      <ActionDialog
        open={voidVisitId !== null}
        title={isRtl ? 'إبطال الحصة المسجلة' : 'Void Check-in Visit'}
        description={
          isRtl
            ? 'سيتم إرجاع الحصة تلقائياً لرصيد المشترك وحفظ السبب.'
            : 'The session will be restored to the member subscription.'
        }
        label={isRtl ? 'سبب الإبطال' : 'Reason'}
        defaultValue={isRtl ? 'خطأ في المسح' : 'Scan mistake'}
        confirmText={isRtl ? 'تأكيد الإبطال' : 'Confirm Void'}
        cancelText={isRtl ? 'تراجع' : 'Cancel'}
        danger
        onConfirm={handleConfirmVoid}
        onClose={() => setVoidVisitId(null)}
      />
    </div>
  );
}
