import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Printer,
  RefreshCw,
  CreditCard,
  Download,
  X,
  Eye,
  Users,
  CheckCircle2,
  AlertCircle,
  Wallet,
} from 'lucide-react';
import type { ActiveSubscriptionSummary, AppSettings, Invoice, Member, User, Visit } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { RenewModal } from '../components/RenewModal';
import { ActionDialog, Segmented, Sheet } from '../components/ui/corbel-primitives';
import { exportMemberCardPng } from '../utils/cardCanvas';
import { formatDzd } from '../utils/format';

interface MembersPageProps {
  user: User;
  settings: AppSettings;
  onOpenMetrics?: (memberId: number) => void;
  onOpenFreeze?: (memberId: number) => void;
  toast: (text: string) => void;
}

export function MembersPage({ user, settings, onOpenMetrics, onOpenFreeze, toast }: MembersPageProps) {
  const { isRtl } = useLocale();
  const [allMembers, setAllMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [creditMember, setCreditMember] = useState<Member | null>(null);
  const [cardPreview, setCardPreview] = useState<{ member: Member; html: string } | null>(null);
  const [cardTheme, setCardTheme] = useState<'dark' | 'light'>('dark');
  const [cardTier, setCardTier] = useState<string>('');
  const [cardKashida, setCardKashida] = useState<boolean>(true);
  const [detail, setDetail] = useState<{
    member: Member;
    visits: Visit[];
    subscriptions: ActiveSubscriptionSummary[];
    invoices: Invoice[];
  } | null>(null);

  const load = useCallback(async () => {
    const list = await window.api.members.list({ status: 'all' });
    setAllMembers(list);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = useMemo(() => {
    const total = allMembers.length;
    const active = allMembers.filter((m) => Boolean(m.active_sub)).length;
    const expired = total - active;
    const totalCredit = allMembers.reduce((s, m) => s + m.credit_balance, 0);
    return { total, active, expired, totalCredit };
  }, [allMembers]);

  const members = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMembers.filter((m) => {
      if (statusFilter === 'active' && !m.active_sub) return false;
      if (statusFilter === 'expired' && m.active_sub) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        (m.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [allMembers, search, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await window.api.members.create({ full_name: newName, phone: newPhone });
    setNewName('');
    setNewPhone('');
    setShowAdd(false);
    toast(isRtl ? 'تمت إضافة المشترك وتوليد رمز بطاقة فريد' : 'Member added with random card code');
    load();
  };

  const handleOpenDetail = async (member: Member) => {
    const res = await window.api.members.get(member.id);
    if (res) setDetail(res);
  };

  const refreshCard = async (member: Member, theme: 'dark' | 'light', tierLabel: string, kashida: boolean) => {
    const html = await window.api.print.cardHtml(member.id, {
      theme,
      tierLabel: tierLabel || undefined,
      kashida,
    });
    setCardPreview({ member, html });
  };

  const handlePrintCard = async (member: Member) => {
    setCardTier('');
    await refreshCard(member, cardTheme, '', cardKashida);
  };

  const handleConfirmCredit = async (raw: string) => {
    if (!creditMember) return;
    const amount = Number(raw);
    if (!amount || amount <= 0) return;
    await window.api.members.settleCredit(creditMember.id, amount);
    toast(isRtl ? `تم تسجيل تسديد مبلغ ${formatDzd(amount)}` : `Settled ${formatDzd(amount)}`);
    setCreditMember(null);
    load();
  };

  const handleRegenerateCode = async (memberId: number) => {
    const newCode = await window.api.members.regenerateCode(memberId);
    toast(isRtl ? `تم توليد رمز جديد: ${newCode}` : `New code generated: ${newCode}`);
    const res = await window.api.members.get(memberId);
    if (res) setDetail(res);
    load();
  };

  return (
    <div className="space-y-4">
      {/* ERP-OTTS-VII 4 KPI Strip (matches 12_customers_list.png) */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'إجمالي المشتركين' : 'Total Members'}</span>
            <Users className="h-4 w-4 text-[var(--cb-primary)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-text)]">{kpis.total}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'اشتراكات نشطة' : 'Active Plans'}</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--cb-up)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-up)]">{kpis.active}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'منتهية / بدون اشتراك' : 'Expired'}</span>
            <AlertCircle className="h-4 w-4 text-[var(--cb-down)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-down)]">{kpis.expired}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'إجمالي الكريدي المستحق' : 'Credit Due'}</span>
            <Wallet className="h-4 w-4 text-[var(--cb-warn)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-warn)]">
            {formatDzd(kpis.totalCredit)}
          </div>
        </div>
      </div>

      {/* Filter & Primary Action Toolbar */}
      <div className="cb-pane flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 cb-faint ${
              isRtl ? 'right-3.5' : 'left-3.5'
            }`}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isRtl ? 'ابحث بالاسم، الهاتف أو رمز البطاقة...' : 'Search name, phone or card code...'}
            className={`cb-input ${isRtl ? 'pr-10' : 'pl-10'}`}
          />
        </div>
        <Segmented
          small
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            { id: 'all', label: `${isRtl ? 'الكل' : 'All'} (${kpis.total})` },
            { id: 'active', label: `${isRtl ? 'نشط' : 'Active'} (${kpis.active})` },
            { id: 'expired', label: `${isRtl ? 'منتهي' : 'Expired'} (${kpis.expired})` },
          ]}
        />
        <button onClick={() => setShowAdd(true)} className="cb-btn cb-btn-sport h-10 px-5">
          <UserPlus size={16} />
          {isRtl ? 'مشترك جديد' : 'New Member'}
        </button>
      </div>

      <div className="cb-pane overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
              <tr>
                <th className="px-4 py-3 text-start">{isRtl ? 'المشترك' : 'Member'}</th>
                <th className="px-4 py-3 text-start">{isRtl ? 'رمز البطاقة' : 'Card Code'}</th>
                <th className="px-4 py-3 text-start">{isRtl ? 'الاشتراك الحالي' : 'Active Plan'}</th>
                <th className="px-4 py-3 text-start">{isRtl ? 'الحصص الباقية' : 'Sessions'}</th>
                {settings.loyalty_enabled && <th className="px-4 py-3 text-start">{isRtl ? 'النقاط' : 'Points'}</th>}
                {settings.credit_enabled && <th className="px-4 py-3 text-start">{isRtl ? 'الكريدي' : 'Credit'}</th>}
                <th className="px-4 py-3 text-start">{isRtl ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cb-line)]">
              {members.map((m) => (
                <tr key={m.id} className="cb-row">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[var(--cb-text)]">{m.full_name}</div>
                    <div className="cb-faint text-xs tabular-nums">
                      <span dir="ltr" className="inline-block">
                        {m.phone || '—'}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-bold cb-muted">
                    <span dir="ltr" className="inline-block">
                      {m.code}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {m.active_sub ? (
                      <div>
                        <span className="inline-flex rounded-full bg-[var(--cb-up-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--cb-up)]">
                          {m.active_sub.plan_name}
                        </span>
                        <div className="cb-faint mt-1 text-xs tabular-nums">
                          <span dir="ltr" className="inline-block">
                            {m.active_sub.ends_on}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex rounded-full bg-[var(--cb-down-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--cb-down)]">
                        {isRtl ? 'منتهي / غير مشترك' : 'Expired'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-extrabold tabular-nums">
                    {m.active_sub ? (
                      m.active_sub.sessions_remaining === null ? (
                        <span>{isRtl ? 'مفتوح' : 'Unlimited'}</span>
                      ) : (
                        <span
                          dir="ltr"
                          className={m.active_sub.sessions_remaining <= 2 ? 'text-[var(--cb-warn)]' : ''}
                        >
                          {m.active_sub.sessions_remaining} / {m.active_sub.sessions_total}
                        </span>
                      )
                    ) : (
                      '—'
                    )}
                  </td>
                  {settings.loyalty_enabled && (
                    <td className="px-4 py-3 tabular-nums">
                      <span className="text-xs font-bold text-[var(--cb-primary)]">
                        {m.loyalty_points} {isRtl ? 'نقطة' : 'pts'}
                      </span>
                    </td>
                  )}
                  {settings.credit_enabled && (
                    <td className="px-4 py-3 tabular-nums">
                      {m.credit_balance > 0 ? (
                        <button
                          onClick={() => setCreditMember(m)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--cb-down)]/30 bg-[var(--cb-down-soft)] px-2.5 py-1 text-xs font-bold text-[var(--cb-down)]"
                        >
                          <CreditCard size={13} />
                          {formatDzd(m.credit_balance)}
                        </button>
                      ) : (
                        <span className="inline-flex rounded-full bg-[var(--cb-up-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--cb-up)]">
                          {isRtl ? 'خالٍ من الدين' : 'Clear'}
                        </span>
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setRenewMember(m)}
                        className="cb-btn cb-btn-sport h-8 px-3 text-xs"
                      >
                        <RefreshCw size={13} />
                        {isRtl ? 'تجديد' : 'Renew'}
                      </button>
                      <button
                        onClick={() => handlePrintCard(m)}
                        className="cb-btn h-8 px-2.5 text-xs"
                        title={isRtl ? 'طباعة بطاقة CR80' : 'Print Card'}
                      >
                        <Printer size={13} />
                      </button>
                      <button
                        onClick={() => handleOpenDetail(m)}
                        className="cb-btn h-8 px-2.5 text-xs"
                        title={isRtl ? 'التفاصيل' : 'Details'}
                      >
                        <Eye size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {members.length === 0 && (
                <tr>
                  <td colSpan={7} className="cb-muted px-4 py-10 text-center text-sm">
                    {isRtl ? 'لا يوجد مشتركون مطابقون للبحث' : 'No matching members'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Member Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleCreate} className="cb-float w-full max-w-md space-y-4 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'إضافة مشترك جديد' : 'Add Member'}</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الاسم الكامل *' : 'Full Name *'}</label>
              <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className="cb-input" autoFocus />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'رقم الهاتف' : 'Phone'}</label>
              <input type="text" dir="ltr" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="0550 00 00 00" className="cb-input text-start" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ المشترك' : 'Save Member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Card Preview Modal — CR80 Bank-Card Edition */}
      {cardPreview && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4">
          <div className="cb-float w-full max-w-xl space-y-4 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">
                  {isRtl ? `بطاقة: ${cardPreview.member.full_name}` : `Card: ${cardPreview.member.full_name}`}
                </h3>
                <p className="cb-faint text-xs">
                  {isRtl ? 'مقاس CR80 القياسي (85.6 × 53.98 مم)' : 'Standard CR80 (85.6 × 53.98 mm)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCardPreview(null)}
                className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'نسخة البطاقة' : 'Card Edition'}
                </label>
                <Segmented
                  small
                  label="Card Theme"
                  value={cardTheme}
                  onChange={(t) => {
                    setCardTheme(t);
                    refreshCard(cardPreview.member, t, cardTier, cardKashida);
                  }}
                  items={[
                    { id: 'dark', label: isRtl ? 'داكنة' : 'Dark' },
                    { id: 'light', label: isRtl ? 'بيضاء' : 'White' },
                  ]}
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'عنوان الاشتراك' : 'Plan Header'}
                </label>
                <select
                  value={cardTier}
                  onChange={(e) => {
                    const nextTier = e.target.value;
                    setCardTier(nextTier);
                    refreshCard(cardPreview.member, cardTheme, nextTier, cardKashida);
                  }}
                  className="cb-input h-9 text-xs font-semibold"
                >
                  <option value="">{isRtl ? 'تلقائي من الاشتراك' : 'Auto from plan'}</option>
                  <option value="الاشتراك الشهري">الاشتراك الشهري</option>
                  <option value="الاشتراك الأسبوعي">الاشتراك الأسبوعي</option>
                  <option value="الاشتراك السنوي">الاشتراك السنوي</option>
                </select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold cb-muted">
              <input
                type="checkbox"
                checked={cardKashida}
                onChange={(e) => {
                  const next = e.target.checked;
                  setCardKashida(next);
                  refreshCard(cardPreview.member, cardTheme, cardTier, next);
                }}
                className="h-4 w-4 accent-[var(--cb-primary)]"
              />
              {isRtl ? 'تفعيل تطويل نهايات الحروف العربية (الكشيدة)' : 'Enable Arabic kashida stretching'}
            </label>

            <div className="flex items-center justify-center rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-4">
              <iframe
                title="card-preview"
                srcDoc={cardPreview.html}
                className="aspect-[85.6/53.98] w-full max-w-[470px] overflow-hidden rounded-[14px] border-0 bg-transparent shadow-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  exportMemberCardPng(cardPreview.member, {
                    theme: cardTheme,
                    tierLabel: cardTier || undefined,
                    kashida: cardKashida,
                  });
                  toast(isRtl ? 'تم تصدير البطاقة بصيغة PNG بدقة عالية' : 'High-res PNG card downloaded');
                }}
                className="cb-btn w-full"
              >
                <Download size={16} />
                {isRtl ? 'تحميل PNG (1027×648)' : 'Download PNG (1027×648)'}
              </button>
              <button
                type="button"
                onClick={() => window.api.print.printHtml(cardPreview.html, 85.6)}
                className="cb-btn cb-btn-sport w-full"
              >
                <Printer size={16} />
                {isRtl ? 'طباعة البطاقة (85.6 × 53.98 مم)' : 'Print Card (85.6 × 53.98 mm)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Detail Sheet */}
      <Sheet
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.member.full_name ?? ''}
        footer={
          detail && (
            <>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => handleRegenerateCode(detail.member.id)}
                  className="cb-btn cb-btn-sm"
                >
                  {isRtl ? 'تغيير رمز البطاقة' : 'Regenerate Code'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const m = detail.member;
                  setDetail(null);
                  setRenewMember(m);
                }}
                className="cb-btn cb-btn-sport cb-btn-sm"
              >
                <RefreshCw size={14} />
                {isRtl ? 'تجديد الاشتراك' : 'Renew'}
              </button>
            </>
          )
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="cb-well rounded-xl p-3">
                <div className="cb-faint text-xs font-bold">{isRtl ? 'رمز البطاقة' : 'Card Code'}</div>
                <div className="mt-0.5 font-mono text-xs font-extrabold" dir="ltr">
                  {detail.member.code}
                </div>
              </div>
              <div className="cb-well rounded-xl p-3">
                <div className="cb-faint text-xs font-bold">{isRtl ? 'نقاط الوفاء' : 'Loyalty Points'}</div>
                <div className="mt-0.5 text-sm font-extrabold text-[var(--cb-primary)] tabular-nums">
                  {detail.member.loyalty_points}
                </div>
              </div>
            </div>

            {(onOpenMetrics || onOpenFreeze) && (
              <div className="flex flex-wrap gap-2">
                {onOpenMetrics && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = detail.member.id;
                      setDetail(null);
                      onOpenMetrics(id);
                    }}
                    className="cb-btn cb-btn-sm flex-1"
                  >
                    {isRtl ? 'القياسات والبرامج' : 'Metrics & Plans'}
                  </button>
                )}
                {onOpenFreeze && detail.member.active_sub && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = detail.member.id;
                      setDetail(null);
                      onOpenFreeze(id);
                    }}
                    className="cb-btn cb-btn-sm flex-1"
                  >
                    {isRtl ? 'تجميد / تحويل' : 'Freeze / Transfer'}
                  </button>
                )}
              </div>
            )}

            <div>
              <h4 className="mb-2 text-xs font-extrabold cb-muted">{isRtl ? 'آخر الزيارات' : 'Recent Visits'}</h4>
              <div className="divide-y divide-[var(--cb-line)] rounded-2xl border border-[var(--cb-line)]">
                {detail.visits.slice(0, 8).map((v) => (
                  <div key={v.id} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="font-semibold">{v.plan_name}</span>
                    <span className="font-mono cb-faint" dir="ltr">{v.checked_in_at.slice(0, 16)}</span>
                  </div>
                ))}
                {detail.visits.length === 0 && (
                  <div className="cb-muted p-4 text-center text-xs">{isRtl ? 'لا توجد زيارات بعد' : 'No visits yet'}</div>
                )}
              </div>
            </div>
          </div>
        )}
      </Sheet>

      <ActionDialog
        open={Boolean(creditMember)}
        title={isRtl ? 'تسديد دين (كريدي)' : 'Settle Credit Balance'}
        description={
          creditMember
            ? isRtl
              ? `الدين الحالي على ${creditMember.full_name}: ${formatDzd(creditMember.credit_balance)}`
              : `Current balance for ${creditMember.full_name}: ${formatDzd(creditMember.credit_balance)}`
            : ''
        }
        label={isRtl ? 'المبلغ المدفوع (دج)' : 'Amount Paid (DZD)'}
        defaultValue={creditMember ? String(creditMember.credit_balance) : ''}
        inputType="number"
        confirmText={isRtl ? 'تأكيد الدفع' : 'Confirm Payment'}
        cancelText={isRtl ? 'إلغاء' : 'Cancel'}
        onConfirm={handleConfirmCredit}
        onClose={() => setCreditMember(null)}
      />

      {renewMember && (
        <RenewModal
          member={renewMember}
          settings={settings}
          onClose={() => setRenewMember(null)}
          onRenewed={() => {
            setRenewMember(null);
            toast(isRtl ? 'تم تجديد الاشتراك بنجاح' : 'Subscription renewed');
            load();
          }}
        />
      )}
    </div>
  );
}
