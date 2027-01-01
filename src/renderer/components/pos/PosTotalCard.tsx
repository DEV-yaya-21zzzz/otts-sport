import { memo } from 'react';
import { AlertTriangle, User, X } from 'lucide-react';
import type { Member } from '../../../shared/types';
import { useLocale } from '../../context/LocaleContext';
import { formatDzd } from '../../utils/format';

interface PosTotalCardProps {
  grandTotal: number;
  subtotal: number;
  discountAmount: number;
  pointsDiscount: number;
  itemCount: number;
  member: Member | null;
  loyaltyEnabled: boolean;
  onOpenCustomerPanel: () => void;
  onClearCustomer: () => void;
}

function formatBigMoney(val: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);
}

function MemberInitial({ name }: { name: string }) {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--cb-primary-soft)] text-xs font-bold text-[var(--cb-primary)]">
      {initial}
    </span>
  );
}

export const PosTotalCard = memo(function PosTotalCard({
  grandTotal,
  subtotal,
  discountAmount,
  pointsDiscount,
  itemCount,
  member,
  loyaltyEnabled,
  onOpenCustomerPanel,
  onClearCustomer,
}: PosTotalCardProps) {
  const { isRtl } = useLocale();
  const hasDue = Boolean(member && member.credit_balance > 0);
  const hasPoints = Boolean(member && loyaltyEnabled && member.loyalty_points > 0);
  const hasSub = Boolean(member?.active_sub);
  const hasExtras = discountAmount > 0 || pointsDiscount > 0;
  const lowSessions =
    hasSub &&
    member?.active_sub?.sessions_remaining !== null &&
    member!.active_sub!.sessions_remaining! <= 2;

  return (
    <section
      aria-label={isRtl ? 'السعر الإجمالي' : 'Grand Total'}
      className="relative shrink-0 overflow-hidden rounded-xl border border-[#1d2820] bg-[#0a0d0b] text-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        {/* RTL Start: Horizontal vivid neon grand total display */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-zinc-400 sm:text-sm">
              {isRtl ? 'السعر الإجمالي' : 'Grand Total'}
            </span>
            {hasExtras && (
              <span className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-medium text-zinc-200 tabular-nums">
                {isRtl ? 'فرعي' : 'Sub'} {formatDzd(subtotal)}
                {discountAmount > 0
                  ? ` · ${isRtl ? 'خصم' : 'Disc'} −${formatDzd(discountAmount)}`
                  : ''}
                {pointsDiscount > 0
                  ? ` · ${isRtl ? 'نقاط' : 'Pts'} −${formatDzd(pointsDiscount)}`
                  : ''}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2" dir="ltr">
            <span
              data-testid="pos-neon-total"
              className="text-[34px] font-extrabold leading-none tracking-[-0.03em] text-[#39ff14] tabular-nums sm:text-[44px]"
              style={{ textShadow: '0 0 18px rgba(57, 255, 20, 0.35)' }}
            >
              {formatBigMoney(grandTotal)}
            </span>
            <span
              className="text-base font-semibold text-[#86efac] sm:text-lg"
              dir={isRtl ? 'rtl' : 'ltr'}
            >
              {isRtl ? 'دج' : 'DZD'}
            </span>
          </div>
        </div>

        {/* RTL End: Item count + F1 Member picker */}
        <div className="flex flex-col items-end gap-2">
          <span className="text-xs font-medium text-zinc-400">
            {isRtl ? 'عدد الأصناف:' : 'Items:'}{' '}
            <strong className="text-sm font-bold text-white tabular-nums">{itemCount}</strong>
          </span>

          <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onOpenCustomerPanel}
              data-testid="pos-customer-trigger"
              title={isRtl ? 'اختيار أو تغيير المشترك (F1)' : 'Select member (F1)'}
              className={`inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors sm:text-sm ${
                member
                  ? 'border-[#39ff14]/40 bg-[#121e15] text-white hover:bg-[#17281b]'
                  : 'border-white/15 bg-white/10 text-zinc-100 hover:bg-white/15'
              }`}
            >
              {member ? (
                <MemberInitial name={member.full_name} />
              ) : (
                <User className="h-4 w-4 shrink-0 text-[#39ff14]" strokeWidth={1.75} />
              )}
              <span className="max-w-[160px] truncate sm:max-w-[210px]">
                {member ? member.full_name : isRtl ? 'زبون عابر' : 'Walk-in'}
              </span>
              {member && (
                <span className="shrink-0 rounded-md border border-[#39ff14]/30 bg-[#0d1610] px-1.5 py-0.5 text-xs font-bold text-[#86efac]">
                  {hasSub
                    ? member.active_sub?.sessions_remaining === null
                      ? isRtl
                        ? 'مفتوح'
                        : 'VIP'
                      : `${member.active_sub?.sessions_remaining} ${isRtl ? 'حصة' : 'left'}`
                    : isRtl
                      ? 'بدون اشتراك'
                      : 'Expired'}
                </span>
              )}
              <kbd
                className="hidden rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-xs font-semibold text-zinc-300 sm:inline-block"
                dir="ltr"
              >
                F1
              </kbd>
            </button>

            {member && (
              <button
                type="button"
                onClick={onClearCustomer}
                title={isRtl ? 'رجوع لزبون عابر' : 'Switch to walk-in'}
                aria-label={isRtl ? 'إلغاء تحديد المشترك' : 'Clear member'}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-zinc-300 transition-colors hover:bg-red-500/20 hover:text-red-300"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>

          {(hasDue || hasPoints) && (
            <div className="flex flex-wrap items-center justify-end gap-1.5 text-xs font-bold">
              {hasDue && (
                <span className="whitespace-nowrap rounded-md border border-red-400/35 bg-red-500/15 px-2 py-0.5 text-red-200 tabular-nums">
                  {isRtl ? 'عليه دين:' : 'Due:'} {formatDzd(member!.credit_balance)}
                </span>
              )}
              {hasPoints && (
                <span className="whitespace-nowrap rounded-md border border-[#39ff14]/35 bg-[#39ff14]/10 px-2 py-0.5 text-[#bef264] tabular-nums">
                  {member!.loyalty_points} {isRtl ? 'نقطة ولاء' : 'pts'}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {lowSessions && member?.active_sub && (
        <div className="flex items-center gap-2 border-t border-amber-400/25 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span>
            {isRtl
              ? `تنبيه: تبقّت ${member.active_sub.sessions_remaining} حصص فقط في اشتراك ${member.full_name}`
              : `Warning: Only ${member.active_sub.sessions_remaining} sessions left on ${member.full_name}'s plan`}
          </span>
        </div>
      )}
    </section>
  );
});
