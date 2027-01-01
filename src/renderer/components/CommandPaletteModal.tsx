import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Boxes,
  CalendarClock,
  CalendarRange,
  Clock,
  LayoutGrid,
  PauseCircle,
  Receipt,
  ScanBarcode,
  Search,
  Settings,
  ShoppingCart,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { Member, Product } from '../../shared/types';
import type { TabId } from '../App';
import { useLocale } from '../context/LocaleContext';
import { loadGymOps } from '../utils/gymOpsStore';
import { formatDzd } from '../utils/format';

interface CommandItem {
  id: string;
  kind: 'page' | 'member' | 'product';
  title: string;
  subtitle: string;
  badge: string;
  tab: TabId;
  icon: typeof LayoutGrid;
}

export function CommandPaletteModal({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: TabId) => void;
}) {
  const { isRtl } = useLocale();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [members, setMembers] = useState<Member[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
    window.setTimeout(() => inputRef.current?.focus(), 30);
    Promise.all([
      window.api.members.list({ status: 'all' }).catch(() => []),
      window.api.products.list(false).catch(() => []),
    ]).then(([m, p]) => {
      setMembers(m);
      setProducts(p);
    });
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const pages: CommandItem[] = [
      {
        id: 'p:dashboard',
        kind: 'page',
        title: isRtl ? 'لوحة التحكم' : 'Dashboard',
        subtitle: isRtl ? 'المؤشرات والأداء اليومي للصالة' : 'Daily KPIs & analytics',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'dashboard',
        icon: LayoutGrid,
      },
      {
        id: 'p:checkin',
        kind: 'page',
        title: isRtl ? 'مسح الاشتراكات والدخول اليومي' : 'Daily Card Check-in',
        subtitle: isRtl ? 'البطاقة ثلاثية الأبعاد وقارئ الباركود' : '3D card flip & barcode scanner',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'checkin',
        icon: ScanBarcode,
      },
      {
        id: 'p:pos',
        kind: 'page',
        title: isRtl ? 'نقطة البيع السريعة (POS)' : 'Quick POS',
        subtitle: isRtl ? 'بيع الحصص، المكملات، البطاقات والاشتراكات' : 'Sell sessions, supplements & plans',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'pos',
        icon: ShoppingCart,
      },
      {
        id: 'p:coaches',
        kind: 'page',
        title: isRtl ? 'المدربون والحصص الجماعية' : 'Coaches & Classes',
        subtitle: isRtl ? 'الجدول الزمني، الحجوزات، الحضور والعمولات' : 'Schedule, attendance & commissions',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'coaches',
        icon: CalendarClock,
      },
      {
        id: 'p:members',
        kind: 'page',
        title: isRtl ? 'المشتركون والديون' : 'Members & Credit',
        subtitle: isRtl ? 'بطاقات CR80، التجديد، نقاط الوفاء والكشوف' : 'CR80 cards, renewals & credit',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'members',
        icon: Users,
      },
      {
        id: 'p:plans',
        kind: 'page',
        title: isRtl ? 'فئات الاشتراكات' : 'Subscription Plans',
        subtitle: isRtl ? 'الأسعار، عدد الحصص، المدة والحد اليومي' : 'Prices, sessions & limits',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'plans',
        icon: CalendarRange,
      },
      {
        id: 'p:subs_ops',
        kind: 'page',
        title: isRtl ? 'التجميد والتحويل والحضور' : 'Freeze & Attendance',
        subtitle: isRtl ? 'تجميد الاشتراكات، التحويل، ساعات الذروة والمنقطعون' : 'Freeze, transfer & peak analytics',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'subs_ops',
        icon: PauseCircle,
      },
      {
        id: 'p:metrics',
        kind: 'page',
        title: isRtl ? 'قياسات الجسم والبرامج التدريبية' : 'Body Metrics & Programs',
        subtitle: isRtl ? 'الوزن، BMI، منحنى التطور وخطط التمرين' : 'BMI, deltas & workout templates',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'metrics',
        icon: Activity,
      },
      {
        id: 'p:shifts',
        kind: 'page',
        title: isRtl ? 'الصندوق والمناوبات والعمولات' : 'Cash Shifts & Commissions',
        subtitle: isRtl ? 'فتح وإغلاق الصندوق Z-Report وصرف عمولات المدربين' : 'Z-Reports & coach payouts',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'shifts',
        icon: Clock,
      },
      {
        id: 'p:stock',
        kind: 'page',
        title: isRtl ? 'المنتجات والمخزون' : 'Products & Stock',
        subtitle: isRtl ? 'المكملات والمشروبات وتنبيهات النفاد' : 'Supplements, drinks & alerts',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'stock',
        icon: Boxes,
      },
      {
        id: 'p:invoices',
        kind: 'page',
        title: isRtl ? 'الفواتير والتقارير والمصاريف' : 'Invoices, Reports & Expenses',
        subtitle: isRtl ? 'التقارير اليومية والشهرية ووصول 58/85 مم' : 'Daily, monthly & expense reports',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'invoices',
        icon: Receipt,
      },
      {
        id: 'p:settings',
        kind: 'page',
        title: isRtl ? 'الإعدادات والنظام' : 'Settings & System',
        subtitle: isRtl ? 'المظهر والثيمات، ملف الصالة، الطباعة والنسخ الاحتياطي' : 'Appearance, profile, printer & backup',
        badge: isRtl ? 'انتقال' : 'Open',
        tab: 'settings',
        icon: Settings,
      },
    ];

    const q = query.trim().toLowerCase();
    if (!q) return pages;

    const ops = loadGymOps();
    const matchedPages = pages.filter(
      (p) => p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)
    );
    const matchedMembers: CommandItem[] = members
      .filter(
        (m) =>
          m.full_name.toLowerCase().includes(q) ||
          m.code.toLowerCase().includes(q) ||
          (m.phone || '').includes(q)
      )
      .slice(0, 5)
      .map((m) => ({
        id: `m:${m.id}`,
        kind: 'member',
        title: m.full_name,
        subtitle: `${m.code} · ${m.active_sub ? m.active_sub.plan_name : isRtl ? 'بدون اشتراك' : 'No plan'}`,
        badge: isRtl ? 'مشترك' : 'Member',
        tab: 'members',
        icon: UserIcon,
      }));
    const matchedCoaches: CommandItem[] = ops.coaches
      .filter((c) => c.full_name.toLowerCase().includes(q) || c.specialty.toLowerCase().includes(q))
      .slice(0, 4)
      .map((c) => ({
        id: `ch:${c.id}`,
        kind: 'page',
        title: c.full_name,
        subtitle: c.specialty,
        badge: isRtl ? 'مدرب' : 'Coach',
        tab: 'coaches',
        icon: CalendarClock,
      }));
    const matchedClasses: CommandItem[] = ops.classes
      .filter((cl) => cl.title.toLowerCase().includes(q))
      .slice(0, 4)
      .map((cl) => ({
        id: `cl:${cl.id}`,
        kind: 'page',
        title: cl.title,
        subtitle: `${cl.date} · ${cl.start_time}`,
        badge: isRtl ? 'حصة' : 'Class',
        tab: 'coaches',
        icon: CalendarClock,
      }));
    const matchedProducts: CommandItem[] = products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
      )
      .slice(0, 5)
      .map((p) => ({
        id: `pr:${p.id}`,
        kind: 'product',
        title: p.name,
        subtitle: `${formatDzd(p.sale_price)} · ${isRtl ? 'المتوفر' : 'Stock'}: ${p.stock_qty}`,
        badge: isRtl ? 'منتج' : 'Item',
        tab: 'stock',
        icon: Boxes,
      }));

    return [...matchedPages, ...matchedMembers, ...matchedCoaches, ...matchedClasses, ...matchedProducts];
  }, [query, members, products, isRtl]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && items[activeIdx]) {
        e.preventDefault();
        onNavigate(items[activeIdx].tab);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIdx, onNavigate, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-start justify-center bg-black/45 p-4 pt-[12vh] backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cb-float flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--cb-line)] px-4 py-3.5">
          <Search className="h-5 w-5 shrink-0 text-[var(--cb-primary)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isRtl
                ? 'ابحث عن صفحة، مشترك، رمز بطاقة، أو منتج...'
                : 'Search page, member, card code, or product...'
            }
            className="flex-1 bg-transparent text-sm font-medium text-[var(--cb-text)] placeholder:text-[var(--cb-faint)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="cb-scroll max-h-[56vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="cb-muted py-12 text-center text-sm">
              {isRtl ? 'لا توجد نتائج مطابقة' : 'No matching results'}
            </div>
          ) : (
            <div className="space-y-1">
              {items.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activeIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onNavigate(item.tab);
                      onClose();
                    }}
                    className={`flex w-full items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-start transition-colors ${
                      active ? 'bg-[var(--cb-primary-soft)]' : 'hover:bg-[var(--cb-surface-2)]'
                    }`}
                  >
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
                        active
                          ? 'border-[var(--cb-primary)] bg-[var(--cb-primary)] text-white'
                          : 'border-[var(--cb-line)] bg-[var(--cb-surface)] text-[var(--cb-muted)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-[var(--cb-text)]">{item.title}</div>
                      <div className="cb-muted truncate text-xs">{item.subtitle}</div>
                    </div>
                    <span className="shrink-0 rounded-full border border-[var(--cb-line)] bg-[var(--cb-surface)] px-2.5 py-1 text-xs font-semibold cb-muted">
                      {item.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-4 py-2 text-xs cb-muted">
          <span>{isRtl ? 'تنقل بالأسهم ↑ ↓ واضغط Enter' : 'Use ↑ ↓ and press Enter'}</span>
          <span className="font-mono">{isRtl ? 'Esc للإغلاق' : 'Esc to close'}</span>
        </div>
      </div>
    </div>
  );
}
