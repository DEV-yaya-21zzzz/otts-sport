import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Boxes,
  CalendarClock,
  CalendarRange,
  ChevronRight,
  Clock,
  Database,
  Dumbbell,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  PanelRight,
  PauseCircle,
  Receipt,
  ScanBarcode,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { AppSettings, DashboardSummary, User } from '../shared/types';
import { useLocale } from './context/LocaleContext';
import { ToastStack, EXPO } from './components/ui/corbel-primitives';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CheckInPage } from './pages/CheckInPage';
import { MembersPage } from './pages/MembersPage';
import { PlansPage } from './pages/PlansPage';
import { PosPage } from './pages/PosPage';
import { StockPage } from './pages/StockPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { SettingsPage } from './pages/SettingsPage';
import { CoachesClassesPage } from './pages/CoachesClassesPage';
import { MetricsProgramsPage } from './pages/MetricsProgramsPage';
import { SubscriptionsOpsPage } from './pages/SubscriptionsOpsPage';
import { ShiftsCommissionsPage } from './pages/ShiftsCommissionsPage';
import {
  loadUiPrefs,
  saveUiPrefs,
  type AppFontScale,
  type AppRadius,
  type GymUiPreferences,
} from './utils/gymStore';

export type TabId =
  | 'dashboard'
  | 'checkin'
  | 'pos'
  | 'coaches'
  | 'members'
  | 'plans'
  | 'subs_ops'
  | 'metrics'
  | 'shifts'
  | 'stock'
  | 'invoices'
  | 'settings';
export type AppPalette = 'apple' | 'royal' | 'emerald' | 'petrol' | 'sport' | 'mono' | 'ocean' | 'pastel';
export type AppTheme = 'light' | 'dark';

interface NavEntry {
  id: TabId;
  ar: string;
  en: string;
  icon: typeof LayoutGrid;
  group: 'ops' | 'members' | 'finance';
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', ar: 'لوحة التحكم', en: 'Dashboard', icon: LayoutGrid, group: 'ops' },
  { id: 'checkin', ar: 'مسح الدخول اليومي', en: 'Card Check-in', icon: ScanBarcode, group: 'ops' },
  { id: 'pos', ar: 'نقطة البيع السريعة', en: 'Quick POS', icon: ShoppingCart, group: 'ops' },
  { id: 'coaches', ar: 'المدربون والحصص', en: 'Coaches & Classes', icon: CalendarClock, group: 'ops' },
  { id: 'members', ar: 'المشتركون والديون', en: 'Members', icon: Users, group: 'members' },
  { id: 'plans', ar: 'فئات الاشتراكات', en: 'Plans', icon: CalendarRange, group: 'members' },
  { id: 'subs_ops', ar: 'التجميد والحضور', en: 'Freeze & Attendance', icon: PauseCircle, group: 'members' },
  { id: 'metrics', ar: 'القياسات والبرامج', en: 'Metrics & Programs', icon: Activity, group: 'members' },
  { id: 'shifts', ar: 'الصندوق والمناوبات', en: 'Shifts & Payouts', icon: Clock, group: 'finance' },
  { id: 'stock', ar: 'المنتجات والمخزون', en: 'Stock', icon: Boxes, group: 'finance' },
  { id: 'invoices', ar: 'الفواتير والتقارير', en: 'Reports', icon: Receipt, group: 'finance' },
  { id: 'settings', ar: 'الإعدادات', en: 'Settings', icon: Settings, group: 'finance' },
];

export function App() {
  const { locale, dir, isRtl, toggleLocale } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [jumpMemberId, setJumpMemberId] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Array<{ id: number; text: string }>>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [uiPrefs, setUiPrefs] = useState<GymUiPreferences>(() => loadUiPrefs());

  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      return localStorage.getItem('otts_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [palette, setPalette] = useState<AppPalette>(() => {
    try {
      const p = localStorage.getItem('otts_palette') as AppPalette | null;
      return p && ['apple', 'royal', 'emerald', 'petrol', 'sport', 'mono', 'ocean', 'pastel'].includes(p)
        ? p
        : 'apple';
    } catch {
      return 'apple';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('otts_theme', theme);
      localStorage.setItem('otts_palette', palette);
    } catch {
      // ignore
    }
  }, [theme, palette]);

  useEffect(() => {
    saveUiPrefs(uiPrefs);
  }, [uiPrefs]);

  const updateUiPrefs = useCallback((partial: Partial<GymUiPreferences>) => {
    setUiPrefs((prev) => ({ ...prev, ...partial }));
  }, []);

  useEffect(() => {
    window.api.auth.getSession().then((u) => {
      if (u) {
        setUser(u);
        window.api.settings.get().then(setSettings);
      }
    });
  }, []);

  // Global Ctrl+K Command Palette shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!alertsOpen) return;
    const onClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [alertsOpen]);

  const refreshLiveCount = useCallback(async () => {
    if (!user) return;
    try {
      const s = await window.api.dashboard.getSummary();
      setSummary(s);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    refreshLiveCount();
  }, [refreshLiveCount, activeTab]);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, 3000);
  }, []);

  const setThemeWithTransition = (next: AppTheme, btn?: HTMLElement | null) => {
    if (next === theme) return;
    const flip = () => {
      if (rootRef.current) rootRef.current.dataset.theme = next;
      setTheme(next);
    };
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    if (!doc.startViewTransition || !btn) {
      flip();
      return;
    }
    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    doc
      .startViewTransition(flip)
      .ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
          { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)', pseudoElement: '::view-transition-new(root)' }
        );
      })
      .catch(() => {});
  };

  const handleLogin = async (u: User) => {
    setUser(u);
    const s = await window.api.settings.get();
    setSettings(s);
    setActiveTab('dashboard');
  };

  const handleLogout = async () => {
    await window.api.auth.logout();
    setUser(null);
    setSettings(null);
  };

  const todayFormatted = useMemo(() => {
    return new Intl.DateTimeFormat(isRtl ? 'ar-DZ-u-nu-latn' : 'en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  }, [isRtl]);

  const totalAlerts = (summary?.low_stock_count ?? 0) + (summary?.expiring_soon.length ?? 0);

  if (!user || !settings) {
    return (
      <div
        ref={rootRef}
        data-theme={theme}
        data-palette={palette}
        data-radius={uiPrefs.radius}
        data-font-scale={uiPrefs.fontScale}
        dir={dir}
        className="cb min-h-screen"
      >
        <LoginPage onLogin={handleLogin} />
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab)!;
  const opsItems = NAV_ITEMS.filter((n) => n.group === 'ops');
  const memberItems = NAV_ITEMS.filter((n) => n.group === 'members');
  const financeItems = NAV_ITEMS.filter((n) => n.group === 'finance');
  const collapsed = uiPrefs.sidebarCollapsed;

  const renderSidebarContent = (isDrawer = false) => {
    const showLabels = isDrawer || !collapsed;
    return (
      <div className="flex h-full flex-col">
        {/* Brand header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--cb-line)] px-3.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              setMobileMenuOpen(false);
            }}
            className="flex min-w-0 items-center gap-2.5 text-start"
          >
            {uiPrefs.logoDataUrl ? (
              <img
                src={uiPrefs.logoDataUrl}
                alt={settings.gym_name}
                className="h-9 w-9 shrink-0 rounded-xl border border-[var(--cb-line)] object-cover"
              />
            ) : (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]">
                <Dumbbell className="h-5 w-5" strokeWidth={2} />
              </span>
            )}
            {showLabels && (
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-[var(--cb-text)]">
                  {settings.gym_name}
                </div>
                <div className="cb-faint truncate text-[11px]">
                  {isRtl ? 'إدارة صالة الرياضة' : 'Gym Management'}
                </div>
              </div>
            )}
          </button>
          {isDrawer && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Quick Actions matching ERP-OTTS-VII */}
        {showLabels && (
          <div className="space-y-1 border-b border-[var(--cb-line)] p-3">
            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setMobileMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold cb-muted transition hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-text)]"
            >
              <Search className="h-4 w-4" />
              <span>{isRtl ? 'البحث السريع (Ctrl+K)' : 'Quick Search (Ctrl+K)'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('checkin');
                setMobileMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold cb-muted transition hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-text)]"
            >
              <ScanBarcode className="h-4 w-4 text-[var(--cb-primary)]" />
              <span>{isRtl ? 'مسح بطاقة سريعة' : 'Quick Card Scan'}</span>
            </button>
          </div>
        )}

        {/* Grouped Navigation Links */}
        <nav className="cb-scroll flex-1 space-y-4 overflow-y-auto p-3">
          {([
            { label: isRtl ? 'العمليات اليومية' : 'Operations', items: opsItems },
            { label: isRtl ? 'المشتركون والاشتراكات' : 'Memberships', items: memberItems },
            { label: isRtl ? 'المالية والإدارة' : 'Finance & Admin', items: financeItems },
          ] as const).map((grp) => (
            <div key={grp.label}>
              {showLabels && (
                <div className="cb-faint mb-1.5 px-3 text-[11px] font-bold">{grp.label}</div>
              )}
              <div className="space-y-1">
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const on = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={!showLabels ? (isRtl ? item.ar : item.en) : undefined}
                      onClick={() => {
                        setJumpMemberId(null);
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold transition-all ${
                        on
                          ? 'border border-[var(--cb-primary)]/25 bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                          : 'border border-transparent cb-muted hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-text)]'
                      } ${!showLabels ? 'justify-center px-0' : ''}`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={on ? 2.2 : 1.75} />
                      {showLabels && (
                        <span className="flex-1 truncate text-start">{isRtl ? item.ar : item.en}</span>
                      )}
                      {showLabels && item.id === 'stock' && (summary?.low_stock_count ?? 0) > 0 && (
                        <span className="rounded-full bg-[var(--cb-warn-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--cb-warn)]">
                          {summary?.low_stock_count}
                        </span>
                      )}
                      {showLabels && on && <ChevronRight className={`h-3.5 w-3.5 ${isRtl ? 'rotate-180' : ''}`} />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Active User Profile + Logout */}
        <div className="shrink-0 space-y-2 border-t border-[var(--cb-line)] p-3">
          {showLabels ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-[var(--cb-surface-2)] px-3 py-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--cb-primary-soft)] text-xs font-extrabold text-[var(--cb-primary)]">
                {user.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-[var(--cb-text)]">{user.name}</div>
                <div className="cb-faint truncate text-[11px]">
                  {user.role === 'admin'
                    ? isRtl
                      ? 'مدير الصالة'
                      : 'Admin'
                    : isRtl
                      ? 'الاستقبال'
                      : 'Reception'}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <span
                title={user.name}
                className="grid h-9 w-9 place-items-center rounded-full bg-[var(--cb-primary-soft)] text-xs font-extrabold text-[var(--cb-primary)]"
              >
                {user.name.slice(0, 1)}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            title={isRtl ? 'تسجيل الخروج' : 'Sign out'}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold cb-muted transition hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)] ${
              !showLabels ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {showLabels && <span>{isRtl ? 'تسجيل الخروج' : 'Sign Out'}</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        data-theme={theme}
        data-palette={palette}
        data-radius={uiPrefs.radius}
        data-font-scale={uiPrefs.fontScale}
        dir={dir}
        className="cb flex h-screen w-full overflow-hidden"
      >
        {/* Desktop Collapsible RTL/LTR Sidebar (ERP-OTTS-VII Layout) */}
        <aside
          className={`hidden shrink-0 border-e border-[var(--cb-line)] bg-[var(--cb-surface)] transition-[width] duration-200 md:block ${
            collapsed ? 'w-[72px]' : 'w-[250px]'
          }`}
        >
          {renderSidebarContent(false)}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-[90] flex md:hidden">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 h-full w-[264px] border-e border-[var(--cb-line)] bg-[var(--cb-surface)] shadow-2xl">
              {renderSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Main Column: Sticky Frosted Topbar + Scrollable Workspace */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="cb-frosted sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--cb-line)] px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="cb-muted grid h-9 w-9 place-items-center rounded-xl hover:bg-[var(--cb-well)] md:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => updateUiPrefs({ sidebarCollapsed: !collapsed })}
                title={isRtl ? 'طي / توسيع القائمة الجانبية' : 'Toggle sidebar'}
                aria-label="Toggle sidebar"
                className="cb-muted hidden h-9 w-9 place-items-center rounded-xl transition hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)] md:grid"
              >
                <PanelRight className={`h-5 w-5 ${!isRtl ? 'rotate-180' : ''}`} strokeWidth={1.75} />
              </button>
              <span className="h-5 w-px shrink-0 bg-[var(--cb-line)]" />
              <h1
                key={`${activeTab}-${locale}`}
                className="truncate text-base font-extrabold text-[var(--cb-text)] sm:text-lg"
              >
                {isRtl ? currentNav.ar : currentNav.en}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Ctrl+K Command Palette Trigger */}
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-3 text-xs font-medium cb-muted transition hover:text-[var(--cb-text)]"
              >
                <Search className="h-3.5 w-3.5 text-[var(--cb-primary)]" />
                <span className="hidden sm:inline">{isRtl ? 'بحث سريع' : 'Quick search'}</span>
                <kbd className="hidden rounded-md border border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-1.5 py-0.5 font-mono text-[10px] md:inline">
                  Ctrl+K
                </kbd>
              </button>

              {/* Notifications Bell */}
              <div ref={bellRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAlertsOpen((v) => !v)}
                  aria-label="Notifications"
                  className="relative grid h-9 w-9 place-items-center rounded-xl border border-[var(--cb-line-2)] bg-[var(--cb-surface)] text-[var(--cb-text)] transition hover:bg-[var(--cb-surface-2)]"
                >
                  <Bell className="h-4 w-4" />
                  {totalAlerts > 0 && (
                    <span className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {totalAlerts}
                    </span>
                  )}
                </button>

                {alertsOpen && (
                  <div className="cb-float absolute end-0 top-11 z-50 w-72 overflow-hidden rounded-2xl">
                    <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-2.5 text-xs font-bold">
                      <span>{isRtl ? 'تنبيهات الصالة' : 'Gym Alerts'}</span>
                      <span className="cb-muted">{totalAlerts}</span>
                    </div>
                    <div className="divide-y divide-[var(--cb-line)] text-xs">
                      {totalAlerts === 0 ? (
                        <div className="cb-muted px-4 py-6 text-center">
                          {isRtl ? 'كل المؤشرات سليمة حالياً' : 'Everything looks good'}
                        </div>
                      ) : (
                        <>
                          {(summary?.low_stock_count ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setAlertsOpen(false);
                                setActiveTab('stock');
                              }}
                              className="flex w-full items-start gap-2.5 px-4 py-3 text-start hover:bg-[var(--cb-surface-2)]"
                            >
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cb-warn)]" />
                              <div>
                                <div className="font-bold text-[var(--cb-text)]">
                                  {summary?.low_stock_count} {isRtl ? 'منتجات عند الحد الأدنى' : 'low-stock products'}
                                </div>
                                <div className="cb-faint">{isRtl ? 'اضغط لفتح المخزون' : 'Open stock'}</div>
                              </div>
                            </button>
                          )}
                          {(summary?.expiring_soon.length ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setAlertsOpen(false);
                                setActiveTab('members');
                              }}
                              className="flex w-full items-start gap-2.5 px-4 py-3 text-start hover:bg-[var(--cb-surface-2)]"
                            >
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--cb-down)]" />
                              <div>
                                <div className="font-bold text-[var(--cb-text)]">
                                  {summary?.expiring_soon.length}{' '}
                                  {isRtl ? 'اشتراكات قاربت الانتهاء' : 'expiring subscriptions'}
                                </div>
                                <div className="cb-faint">{isRtl ? 'اضغط لمراجعة المشتركين' : 'Review members'}</div>
                              </div>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Local storage status pill */}
              <span className="hidden items-center gap-1.5 rounded-xl border border-[var(--cb-up)]/30 bg-[var(--cb-up-soft)] px-2.5 py-1.5 text-xs font-bold text-[var(--cb-up)] lg:inline-flex">
                <Database className="h-3.5 w-3.5" />
                <span>{isRtl ? 'محلي · نشط' : 'Local · Ready'}</span>
              </span>

              {/* Date pill */}
              <span className="hidden rounded-xl border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-3 py-1.5 text-xs font-medium cb-muted xl:inline-block">
                {todayFormatted}
              </span>

              {/* Language */}
              <button
                type="button"
                onClick={toggleLocale}
                className="inline-flex h-9 items-center justify-center rounded-xl border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-2.5 font-mono text-xs font-bold uppercase text-[var(--cb-text)] transition hover:bg-[var(--cb-surface-2)]"
              >
                {locale.toUpperCase()}
              </button>

              {/* Dark/Light toggle */}
              <button
                type="button"
                onClick={(e) => setThemeWithTransition(theme === 'dark' ? 'light' : 'dark', e.currentTarget)}
                aria-label="Toggle theme"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--cb-line-2)] bg-[var(--cb-surface)] px-3 text-xs font-semibold text-[var(--cb-text)] transition hover:bg-[var(--cb-surface-2)]"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4 text-amber-400" />
                    <span className="hidden sm:inline">{isRtl ? 'فاتح' : 'Light'}</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 text-[var(--cb-primary)]" />
                    <span className="hidden sm:inline">{isRtl ? 'داكن' : 'Dark'}</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Scrollable Page Body */}
          <main
            className={`cb-scroll flex-1 overflow-y-auto ${
              activeTab === 'pos' ? 'p-3 lg:p-3.5' : 'p-4 lg:p-6'
            }`}
          >
            <div className={activeTab === 'pos' ? 'h-full w-full' : 'mx-auto w-full max-w-[1440px]'}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.08 } }}
                  transition={{ duration: 0.16, ease: EXPO }}
                >
                  {activeTab === 'dashboard' && (
                    <DashboardPage
                      user={user}
                      settings={settings}
                      onNavigate={setActiveTab}
                      onDataChanged={refreshLiveCount}
                      toast={toast}
                    />
                  )}
                  {activeTab === 'checkin' && (
                    <CheckInPage
                      user={user}
                      settings={settings}
                      cardThemeDefault={uiPrefs.cardScannerTheme}
                      onDataChanged={refreshLiveCount}
                      toast={toast}
                    />
                  )}
                  {activeTab === 'coaches' && <CoachesClassesPage user={user} toast={toast} />}
                  {activeTab === 'members' && (
                    <MembersPage
                      user={user}
                      settings={settings}
                      toast={toast}
                      onOpenMetrics={(memberId) => {
                        setJumpMemberId(memberId);
                        setActiveTab('metrics');
                      }}
                      onOpenFreeze={(memberId) => {
                        setJumpMemberId(memberId);
                        setActiveTab('subs_ops');
                      }}
                    />
                  )}
                  {activeTab === 'plans' && <PlansPage user={user} toast={toast} />}
                  {activeTab === 'subs_ops' && (
                    <SubscriptionsOpsPage
                      user={user}
                      initialMemberId={jumpMemberId}
                      onDataChanged={refreshLiveCount}
                      toast={toast}
                    />
                  )}
                  {activeTab === 'metrics' && (
                    <MetricsProgramsPage
                      settings={settings}
                      initialMemberId={jumpMemberId}
                      toast={toast}
                    />
                  )}
                  {activeTab === 'shifts' && (
                    <ShiftsCommissionsPage
                      user={user}
                      settings={settings}
                      defaultPaperWidth={uiPrefs.defaultPaperWidth}
                      toast={toast}
                    />
                  )}
                  {activeTab === 'pos' && (
                    <PosPage
                      user={user}
                      settings={settings}
                      toast={toast}
                      onOpenInvoices={() => setActiveTab('invoices')}
                    />
                  )}
                  {activeTab === 'stock' && <StockPage user={user} toast={toast} />}
                  {activeTab === 'invoices' && <InvoicesPage user={user} toast={toast} />}
                  {activeTab === 'settings' && (
                    <SettingsPage
                      user={user}
                      settings={settings}
                      theme={theme}
                      palette={palette}
                      uiPrefs={uiPrefs}
                      onTheme={setThemeWithTransition}
                      onPalette={setPalette}
                      onRadius={(r: AppRadius) => updateUiPrefs({ radius: r })}
                      onFontScale={(fs: AppFontScale) => updateUiPrefs({ fontScale: fs })}
                      onUpdateUiPrefs={updateUiPrefs}
                      onUpdated={setSettings}
                      toast={toast}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        </div>

        <CommandPaletteModal open={cmdOpen} onClose={() => setCmdOpen(false)} onNavigate={setActiveTab} />
        <ToastStack toasts={toasts} />
      </div>
    </MotionConfig>
  );
}
