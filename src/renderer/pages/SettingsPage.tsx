import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  DatabaseBackup,
  Download,
  KeyRound,
  Moon,
  Palette,
  Printer,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type { AppSettings, User, UserRole } from '../../shared/types';
import type { AppPalette, AppTheme } from '../App';
import { useLocale } from '../context/LocaleContext';
import { Switch } from '../components/ui/corbel-primitives';
import {
  exportJsonBackup,
  type AppFontScale,
  type AppRadius,
  type GymUiPreferences,
  type PaperWidthMm,
} from '../utils/gymStore';
import {
  applyFullBackupPayload,
  buildFullBackupPayload,
} from '../utils/gymOpsStore';
import {
  validateBackupPayload,
  type BackupSummary,
} from '../utils/gymOpsEngine';
import type { FullBackupPayload } from '../../shared/types';

type SettingsTab = 'general' | 'appearance' | 'store' | 'printer' | 'security';

interface SettingsPageProps {
  user: User;
  settings: AppSettings;
  theme: AppTheme;
  palette: AppPalette;
  uiPrefs: GymUiPreferences;
  onTheme: (t: AppTheme, el?: HTMLElement | null) => void;
  onPalette: (p: AppPalette) => void;
  onRadius: (r: AppRadius) => void;
  onFontScale: (fs: AppFontScale) => void;
  onUpdateUiPrefs: (partial: Partial<GymUiPreferences>) => void;
  onUpdated: (next: AppSettings) => void;
  toast: (text: string) => void;
}

const PALETTE_CARDS: Array<{
  id: AppPalette;
  ar: string;
  en: string;
  subAr: string;
  subEn: string;
  light: { bg: string; card: string; primary: string; dot: string };
  dark: { bg: string; card: string; primary: string; dot: string };
}> = [
  {
    id: 'apple',
    ar: 'Apple Gallery (القياسي)',
    en: 'Apple Gallery',
    subAr: 'أبيض هادئ وأزرق واضح مع وضع ليلي أسود خالص',
    subEn: 'Clean neutral white & crisp blue with OLED dark',
    light: { bg: '#f5f5f7', card: '#ffffff', primary: '#0066cc', dot: '#111215' },
    dark: { bg: '#050507', card: '#141418', primary: '#2997ff', dot: '#e4e4e7' },
  },
  {
    id: 'royal',
    ar: 'الملكي الكلاسيكي',
    en: 'Royal Classic',
    subAr: 'رمادي دافئ مع أزرق ملكي واضح',
    subEn: 'Warm stone with royal blue accents',
    light: { bg: '#f4f3ef', card: '#ffffff', primary: '#1d4ed8', dot: '#059669' },
    dark: { bg: '#090b10', card: '#141925', primary: '#60a5fa', dot: '#34d399' },
  },
  {
    id: 'emerald',
    ar: 'الزمردي الرياضي',
    en: 'Emerald Athletic',
    subAr: 'أخضر غابات عميق مع لمسة متوازنة',
    subEn: 'Deep forest emerald for clean contrast',
    light: { bg: '#f3f6f4', card: '#ffffff', primary: '#047857', dot: '#d97706' },
    dark: { bg: '#060b09', card: '#121d18', primary: '#34d399', dot: '#fbbf24' },
  },
  {
    id: 'petrol',
    ar: 'البترولي الحديث',
    en: 'Modern Petrol',
    subAr: 'تيل بترولي احترافي مع تباين مريح',
    subEn: 'Modern petrol teal with balanced dark',
    light: { bg: '#f2f6f6', card: '#ffffff', primary: '#0f766e', dot: '#7c3aed' },
    dark: { bg: '#070c0d', card: '#121d1f', primary: '#2dd4bf', dot: '#a78bfa' },
  },
  {
    id: 'sport',
    ar: 'البرتقالي الرياضي (OTTS)',
    en: 'OTTS Sport',
    subAr: 'برتقالي طاقة الصالة مع خلفية محايدة',
    subEn: 'Signature gym orange energy on neutral base',
    light: { bg: '#f6f6f5', card: '#ffffff', primary: '#c2410c', dot: '#18181b' },
    dark: { bg: '#0b0c0e', card: '#16181d', primary: '#fb923c', dot: '#f4f4f5' },
  },
];

export function SettingsPage({
  user,
  settings,
  theme,
  palette,
  uiPrefs,
  onTheme,
  onPalette,
  onRadius,
  onFontScale,
  onUpdateUiPrefs,
  onUpdated,
  toast,
}: SettingsPageProps) {
  const { locale, isRtl, setLocale } = useLocale();
  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [form, setForm] = useState<AppSettings>(settings);
  const [users, setUsers] = useState<User[]>([]);
  const [userModal, setUserModal] = useState<{
    mode: 'create' | 'edit';
    id?: number;
    name: string;
    role: UserRole;
    pin: string;
    active: number;
  } | null>(null);
  const [importPreview, setImportPreview] = useState<{
    payload: FullBackupPayload;
    summary: BackupSummary;
  } | null>(null);
  const isAdmin = user.role === 'admin';

  const loadUsers = async () => {
    setUsers(await window.api.auth.getUsers());
  };

  useEffect(() => {
    setForm(settings);
    loadUsers();
  }, [settings]);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const updated = await window.api.settings.update(form);
    onUpdated(updated);
    toast(isRtl ? 'تم حفظ الإعدادات بنجاح' : 'Settings saved');
  };

  const handleLogoUpload = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateUiPrefs({ logoDataUrl: reader.result });
        toast(isRtl ? 'تم تحديث شعار الصالة' : 'Gym logo updated');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTestThermalPrint = async () => {
    const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>@page{size:${uiPrefs.defaultPaperWidth}mm auto;margin:2mm}body{font-family:system-ui,sans-serif;width:${uiPrefs.defaultPaperWidth - 6}mm;margin:0 auto;text-align:center;font-size:10pt}hr{border:0;border-top:1px dashed #000;margin:6px 0}</style></head><body><strong>${form.gym_name}</strong><br><small>${form.gym_address} · ${form.gym_phone}</small><hr><div>اختبار الطابعة الحرارية (${uiPrefs.defaultPaperWidth} مم)</div><div>عدد النسخ: ${uiPrefs.printerCopies}</div><hr><small>${form.receipt_footer}</small></body></html>`;
    await window.api.print.printHtml(html, uiPrefs.defaultPaperWidth);
    toast(isRtl ? `تم إرسال اختبار الطباعة (${uiPrefs.defaultPaperWidth} مم)` : 'Test receipt sent');
  };

  const handleExportBackup = async () => {
    const payload = buildFullBackupPayload();
    exportJsonBackup(`otts-gym-full-backup-${new Date().toISOString().slice(0, 10)}.json`, payload);
    toast(isRtl ? 'تم تصدير النسخة الاحتياطية الكاملة (JSON)' : 'Full JSON backup exported');
  };

  const handleSelectImportFile = (file?: File | null) => {
    if (!file) return;
    if (!isAdmin) {
      toast(isRtl ? 'استيراد النسخة الاحتياطية متاح للمدير فقط' : 'Admin only');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const checked = validateBackupPayload(parsed);
        if (!checked.ok || !checked.payload || !checked.summary) {
          toast(checked.error || (isRtl ? 'ملف غير صالح' : 'Invalid backup file'));
          return;
        }
        setImportPreview({ payload: checked.payload, summary: checked.summary });
      } catch {
        toast(isRtl ? 'تعذّر قراءة ملف JSON — تأكد من سلامة الملف' : 'Failed to parse JSON');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!importPreview) return;
    applyFullBackupPayload(importPreview.payload);
    setImportPreview(null);
    toast(isRtl ? 'تمت استعادة البيانات — جارٍ تحديث الواجهة...' : 'Backup restored — reloading...');
    window.setTimeout(() => window.location.reload(), 650);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userModal) return;
    try {
      if (userModal.mode === 'create') {
        await window.api.auth.createUser({
          name: userModal.name,
          role: userModal.role,
          pin: userModal.pin,
        });
        toast(isRtl ? 'تم إنشاء المستخدم بنجاح' : 'User created');
      } else if (userModal.id) {
        await window.api.auth.updateUser({
          id: userModal.id,
          name: userModal.name,
          role: userModal.role,
          active: userModal.active,
          pin: userModal.pin || undefined,
        });
        toast(isRtl ? 'تم تحديث بيانات المستخدم' : 'User updated');
      }
      setUserModal(null);
      loadUsers();
    } catch (err) {
      toast((err as Error).message);
    }
  };

  const tabs: Array<{ id: SettingsTab; ar: string; en: string; icon: typeof Palette }> = [
    { id: 'general', ar: 'عام وقواعد الصالة', en: 'General', icon: SlidersHorizontal },
    { id: 'appearance', ar: 'المظهر والثيمات', en: 'Appearance', icon: Palette },
    { id: 'store', ar: 'ملف الصالة', en: 'Gym Profile', icon: Building2 },
    { id: 'printer', ar: 'محرك الطباعة', en: 'Printer', icon: Printer },
    { id: 'security', ar: 'الأمان والنظام', en: 'Security', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-5">
      {/* ERP-OTTS-VII Pill Tab Strip */}
      <div className="cb-noscroll overflow-x-auto">
        <div className="inline-flex min-w-max items-center gap-1 rounded-2xl border border-[var(--cb-line)] bg-[var(--cb-surface)] p-1.5 shadow-sm">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                  active
                    ? 'bg-[var(--cb-primary)] text-white shadow-sm'
                    : 'cb-muted hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-text)]'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.9} />
                <span>{isRtl ? item.ar : item.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. APPEARANCE TAB (Matches 20_settings_appearance.png) */}
      {tab === 'appearance' && (
        <div className="space-y-4">
          <section className="cb-pane space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="text-base font-extrabold text-[var(--cb-text)]">
                {isRtl ? 'المظهر والثيمات' : 'Appearance & Themes'}
              </h2>
              <p className="cb-muted mt-0.5 text-xs">
                {isRtl
                  ? 'اختر نظام الألوان (يدعم الفاتح والداكن) وتخصيص الحواف وحجم الخط فوراً'
                  : 'Choose your dual Light/Dark theme, corner radius, and font scale'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {PALETTE_CARDS.map((pal) => {
                const active = palette === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => onPalette(pal.id)}
                    className={`group flex h-full flex-col overflow-hidden rounded-2xl border text-start transition-all ${
                      active
                        ? 'border-[var(--cb-primary)] ring-2 ring-[var(--cb-primary)]/25'
                        : 'border-[var(--cb-line-2)] hover:border-[var(--cb-primary)]/50'
                    }`}
                  >
                    <div className="grid h-24 w-full grid-cols-2 border-b border-[var(--cb-line)]">
                      {/* Light swatch */}
                      <div
                        className="flex flex-col justify-between p-2.5"
                        style={{ backgroundColor: pal.light.bg }}
                      >
                        <div
                          className="flex items-center justify-between rounded-md px-2 py-1"
                          style={{ backgroundColor: pal.light.card }}
                        >
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: pal.light.primary }} />
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: pal.light.dot }} />
                        </div>
                        <span
                          className="self-start rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: pal.light.primary }}
                        >
                          {isRtl ? 'فاتح' : 'Light'}
                        </span>
                      </div>
                      {/* Dark swatch */}
                      <div
                        className="flex flex-col justify-between p-2.5"
                        style={{ backgroundColor: pal.dark.bg }}
                      >
                        <div
                          className="flex items-center justify-between rounded-md px-2 py-1"
                          style={{ backgroundColor: pal.dark.card }}
                        >
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: pal.dark.primary }} />
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: pal.dark.dot }} />
                        </div>
                        <span
                          className="self-start rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: pal.dark.primary }}
                        >
                          {isRtl ? 'داكن' : 'Dark'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between bg-[var(--cb-surface)] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[var(--cb-text)]">
                          {isRtl ? pal.ar : pal.en}
                        </span>
                        {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--cb-primary)]" />}
                      </div>
                      <p className="cb-faint mt-1 text-[11px] leading-snug">
                        {isRtl ? pal.subAr : pal.subEn}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Light / Dark Visual Cards */}
            <div className="pt-1">
              <div className="mb-2.5 text-xs font-bold text-[var(--cb-text)]">
                {isRtl ? 'وضع الإضاءة' : 'Lighting Mode'}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                {([
                  { id: 'light' as AppTheme, label: isRtl ? 'الوضع الفاتح' : 'Light Mode', icon: Sun, bg: '#f5f5f7', fg: '#0066cc' },
                  { id: 'dark' as AppTheme, label: isRtl ? 'الوضع الداكن' : 'Dark Mode', icon: Moon, bg: '#050507', fg: '#3b82f6' },
                ]).map((item) => {
                  const Icon = item.icon;
                  const active = theme === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={(e) => onTheme(item.id, e.currentTarget)}
                      className={`overflow-hidden rounded-2xl border text-start transition-all ${
                        active
                          ? 'border-[var(--cb-primary)] ring-2 ring-[var(--cb-primary)]/25'
                          : 'border-[var(--cb-line-2)] hover:border-[var(--cb-primary)]/50'
                      }`}
                    >
                      <div
                        className="flex h-20 items-center justify-center"
                        style={{ backgroundColor: item.bg, color: item.fg }}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      <div className="flex items-center justify-between border-t border-[var(--cb-line)] bg-[var(--cb-surface)] px-3.5 py-2.5">
                        <span className="text-xs font-bold text-[var(--cb-text)]">{item.label}</span>
                        {active && <CheckCircle2 className="h-4 w-4 text-[var(--cb-primary)]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Radius, Font Scale, Language & 3D Card Default */}
          <section className="cb-pane grid grid-cols-1 gap-5 p-5 md:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-bold text-[var(--cb-text)]">
                {isRtl ? 'استدارة الحواف والبطاقات' : 'Corner Radius'}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'sharp' as AppRadius, label: isRtl ? 'حادة' : 'Sharp' },
                  { id: 'medium' as AppRadius, label: isRtl ? 'متوسطة' : 'Medium' },
                  { id: 'pill' as AppRadius, label: isRtl ? 'ناعمة (18px)' : 'Soft (18px)' },
                ]).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onRadius(r.id)}
                    className={`h-10 rounded-xl border text-xs font-bold transition ${
                      uiPrefs.radius === r.id
                        ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                        : 'border-[var(--cb-line-2)] cb-muted hover:bg-[var(--cb-surface-2)]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-[var(--cb-text)]">
                {isRtl ? 'حجم الخط والواجهة' : 'Font Scale'}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'sm' as AppFontScale, label: isRtl ? 'صغير' : 'Small' },
                  { id: 'md' as AppFontScale, label: isRtl ? 'قياسي' : 'Standard' },
                  { id: 'lg' as AppFontScale, label: isRtl ? 'كبير' : 'Large' },
                ]).map((fs) => (
                  <button
                    key={fs.id}
                    type="button"
                    onClick={() => onFontScale(fs.id)}
                    className={`h-10 rounded-xl border text-xs font-bold transition ${
                      uiPrefs.fontScale === fs.id
                        ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                        : 'border-[var(--cb-line-2)] cb-muted hover:bg-[var(--cb-surface-2)]'
                    }`}
                  >
                    {fs.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-[var(--cb-text)]">
                {isRtl ? 'لغة الواجهة والاتجاه' : 'Language & Direction'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLocale('ar')}
                  className={`h-10 rounded-xl border text-xs font-bold transition ${
                    locale === 'ar'
                      ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                      : 'border-[var(--cb-line-2)] cb-muted hover:bg-[var(--cb-surface-2)]'
                  }`}
                >
                  العربية (RTL)
                </button>
                <button
                  type="button"
                  onClick={() => setLocale('en')}
                  className={`h-10 rounded-xl border text-xs font-bold transition ${
                    locale === 'en'
                      ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                      : 'border-[var(--cb-line-2)] cb-muted hover:bg-[var(--cb-surface-2)]'
                  }`}
                >
                  English (LTR)
                </button>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-[var(--cb-text)]">
                {isRtl ? 'لون البطاقة في ماسح الدخول (3D)' : '3D Check-in Card Default'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateUiPrefs({ cardScannerTheme: 'dark' })}
                  className={`h-10 rounded-xl border text-xs font-bold transition ${
                    uiPrefs.cardScannerTheme === 'dark'
                      ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                      : 'border-[var(--cb-line-2)] cb-muted hover:bg-[var(--cb-surface-2)]'
                  }`}
                >
                  {isRtl ? 'النسخة الداكنة (Matte Dark)' : 'Matte Dark'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateUiPrefs({ cardScannerTheme: 'light' })}
                  className={`h-10 rounded-xl border text-xs font-bold transition ${
                    uiPrefs.cardScannerTheme === 'light'
                      ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                      : 'border-[var(--cb-line-2)] cb-muted hover:bg-[var(--cb-surface-2)]'
                  }`}
                >
                  {isRtl ? 'النسخة البيضاء (Matte White)' : 'Matte White'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 2. GENERAL TAB */}
      {tab === 'general' && (
        <form onSubmit={handleSave} className="cb-pane space-y-5 p-5 sm:p-6">
          <div>
            <h2 className="text-base font-extrabold text-[var(--cb-text)]">
              {isRtl ? 'القواعد التشغيلية للصالة' : 'Gym Operational Rules'}
            </h2>
            <p className="cb-muted mt-0.5 text-xs">
              {isRtl ? 'تسعير الحصة العابرة، البطاقة، الوفاء، وقواعد المسح اليومي' : 'Pricing, loyalty, credit, and check-in guard rules'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'سعر الحصة الواحدة (زبون عابر - دج)' : 'Single Session Price (DZD)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min={0}
                disabled={!isAdmin}
                value={form.single_session_price ?? 200}
                onChange={(e) => setForm({ ...form, single_session_price: Math.max(0, Number(e.target.value)) })}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'سعر بطاقة الاشتراك CR80 (دج)' : 'CR80 Card Fee (DZD)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min={0}
                disabled={!isAdmin}
                value={form.card_fee_price ?? 150}
                onChange={(e) => setForm({ ...form, card_fee_price: Math.max(0, Number(e.target.value)) })}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'حماية المسح المكرر (دقائق)' : 'Duplicate Scan Guard (min)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min={1}
                disabled={!isAdmin}
                value={form.duplicate_scan_minutes}
                onChange={(e) => setForm({ ...form, duplicate_scan_minutes: Number(e.target.value) })}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'مدة احتساب المتدرب داخل القاعة (ساعات)' : 'Active Window Inside Gym (hrs)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min={1}
                disabled={!isAdmin}
                value={form.active_window_hours}
                onChange={(e) => setForm({ ...form, active_window_hours: Number(e.target.value) })}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'تنبيه الحصص المنخفضة عند ≤' : 'Low Session Warning at ≤'}
              </label>
              <input
                type="number"
                dir="ltr"
                min={1}
                disabled={!isAdmin}
                value={form.warning_sessions_threshold}
                onChange={(e) => setForm({ ...form, warning_sessions_threshold: Number(e.target.value) })}
                className="cb-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between rounded-2xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-4">
              <div>
                <div className="text-sm font-bold text-[var(--cb-text)]">
                  {isRtl ? 'تفعيل نقاط الوفاء (Fidélité)' : 'Enable Loyalty Points'}
                </div>
                <div className="cb-faint text-xs">
                  {isRtl ? 'كسب نقاط عند الشراء واستبدالها بخصم' : 'Earn and redeem points at POS'}
                </div>
              </div>
              <Switch
                on={form.loyalty_enabled}
                disabled={!isAdmin}
                label="Loyalty"
                onChange={(v) => setForm({ ...form, loyalty_enabled: v })}
              />
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-4">
              <div>
                <div className="text-sm font-bold text-[var(--cb-text)]">
                  {isRtl ? 'تفعيل البيع بالكريدي (الديون)' : 'Enable Member Credit'}
                </div>
                <div className="cb-faint text-xs">
                  {isRtl ? 'السماح بتسجيل دفع جزئي أو آجل للمشتركين' : 'Allow partial/credit checkout for members'}
                </div>
              </div>
              <Switch
                on={form.credit_enabled}
                disabled={!isAdmin}
                label="Credit"
                onChange={(v) => setForm({ ...form, credit_enabled: v })}
              />
            </div>
          </div>

          {form.loyalty_enabled && (
            <div className="grid max-w-md grid-cols-2 gap-3">
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'كل (دج) = 1 نقطة' : 'DZD per point'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  disabled={!isAdmin}
                  value={form.loyalty_dzd_per_point}
                  onChange={(e) => setForm({ ...form, loyalty_dzd_per_point: Number(e.target.value) })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'قيمة النقطة (دج)' : 'Point value (DZD)'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  disabled={!isAdmin}
                  value={form.loyalty_point_value_dzd}
                  onChange={(e) => setForm({ ...form, loyalty_point_value_dzd: Number(e.target.value) })}
                  className="cb-input"
                />
              </div>
            </div>
          )}

          {isAdmin && (
            <div className="flex justify-end border-t border-[var(--cb-line)] pt-4">
              <button type="submit" className="cb-btn cb-btn-sport h-10 px-6">
                <Save className="h-4 w-4" />
                {isRtl ? 'حفظ الإعدادات العامة' : 'Save General Settings'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* 3. STORE / GYM PROFILE TAB (Matches 21_settings_store.png) */}
      {tab === 'store' && (
        <form onSubmit={handleSave} className="cb-pane space-y-5 p-5 sm:p-6">
          <div>
            <h2 className="text-base font-extrabold text-[var(--cb-text)]">
              {isRtl ? 'ملف الصالة وهوية الفاتورة' : 'Gym Profile & Branding'}
            </h2>
            <p className="cb-muted mt-0.5 text-xs">
              {isRtl ? 'تظهر هذه البيانات على وصول 58/85 مم وبطاقات المشتركين' : 'Shown on thermal receipts and member cards'}
            </p>
          </div>

          {/* Logo upload well */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-[var(--cb-line-2)] bg-[var(--cb-surface-2)] p-4">
            {uiPrefs.logoDataUrl ? (
              <img
                src={uiPrefs.logoDataUrl}
                alt="Gym Logo"
                className="h-16 w-16 rounded-2xl border border-[var(--cb-line)] object-cover"
              />
            ) : (
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-[var(--cb-primary-soft)] text-lg font-black text-[var(--cb-primary)]">
                {form.gym_name.slice(0, 1)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-[var(--cb-text)]">
                {isRtl ? 'شعار صالة الرياضة' : 'Gym Logo'}
              </div>
              <div className="cb-faint text-xs">
                {isRtl ? 'PNG أو JPG — يُحفظ محلياً ويظهر في الشريط الجانبي' : 'PNG or JPG — stored locally in sidebar'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="cb-btn cb-btn-sm cursor-pointer">
                <Upload className="h-4 w-4" />
                {isRtl ? 'رفع شعار' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                />
              </label>
              {uiPrefs.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateUiPrefs({ logoDataUrl: null })}
                  className="cb-btn cb-btn-sm text-[var(--cb-down)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'اسم الصالة' : 'Gym Name'}
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.gym_name}
                onChange={(e) => setForm({ ...form, gym_name: e.target.value })}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'رقم الهاتف' : 'Phone Number'}
              </label>
              <input
                type="text"
                dir="ltr"
                disabled={!isAdmin}
                value={form.gym_phone}
                onChange={(e) => setForm({ ...form, gym_phone: e.target.value })}
                className="cb-input text-start"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'عنوان الصالة' : 'Gym Address'}
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.gym_address}
                onChange={(e) => setForm({ ...form, gym_address: e.target.value })}
                className="cb-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="cb-muted mb-1 block text-xs font-bold">
                {isRtl ? 'رسالة تذييل الوصل الحراري' : 'Thermal Receipt Footer'}
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={form.receipt_footer}
                onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
                className="cb-input"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="flex justify-end border-t border-[var(--cb-line)] pt-4">
              <button type="submit" className="cb-btn cb-btn-sport h-10 px-6">
                <Save className="h-4 w-4" />
                {isRtl ? 'حفظ ملف الصالة' : 'Save Gym Profile'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* 4. PRINTER ENGINE TAB (Matches 22_settings_printer.png) */}
      {tab === 'printer' && (
        <div className="cb-pane space-y-5 p-5 sm:p-6">
          <div>
            <h2 className="text-base font-extrabold text-[var(--cb-text)]">
              {isRtl ? 'محرك الطباعة الحرارية' : 'Thermal Printer Engine'}
            </h2>
            <p className="cb-muted mt-0.5 text-xs">
              {isRtl ? 'ضبط المقاس الافتراضي لوصول نقطة البيع (58 مم أو 85 مم) وعدد النسخ' : 'Configure default roll width (58mm / 85mm) and copies'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="cb-muted mb-1.5 block text-xs font-bold">
                {isRtl ? 'مقاس ورق الوصل الافتراضي' : 'Default Paper Width'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([85, 58] as PaperWidthMm[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onUpdateUiPrefs({ defaultPaperWidth: w })}
                    className={`h-11 rounded-xl border text-sm font-bold transition ${
                      uiPrefs.defaultPaperWidth === w
                        ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                        : 'border-[var(--cb-line-2)] cb-muted hover:bg-[var(--cb-surface-2)]'
                    }`}
                  >
                    {w} {isRtl ? 'مم' : 'mm'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="cb-muted mb-1.5 block text-xs font-bold">
                {isRtl ? 'عدد النسخ الافتراضي' : 'Default Copies'}
              </label>
              <input
                type="number"
                dir="ltr"
                min={1}
                max={5}
                value={uiPrefs.printerCopies}
                onChange={(e) => onUpdateUiPrefs({ printerCopies: Math.max(1, Math.min(5, Number(e.target.value) || 1)) })}
                className="cb-input h-11"
              />
            </div>

            <div>
              <label className="cb-muted mb-1.5 block text-xs font-bold">
                {isRtl ? 'اسم الطابعة (اختياري)' : 'Printer Name (optional)'}
              </label>
              <input
                type="text"
                value={form.printer_name}
                onChange={(e) => setForm({ ...form, printer_name: e.target.value })}
                placeholder={isRtl ? 'مثال: Epson TM-T20III' : 'e.g. Epson TM-T20III'}
                className="cb-input h-11"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-4">
            <div className="text-xs">
              <div className="font-bold text-[var(--cb-text)]">
                {isRtl ? 'طباعة صفحة اختبار حرارية' : 'Print Thermal Test Page'}
              </div>
              <div className="cb-faint">
                {isRtl
                  ? `سيتم توليد وصل تجريبي بعرض ${uiPrefs.defaultPaperWidth} مم للتحقق من الهوامش`
                  : `Generates a ${uiPrefs.defaultPaperWidth}mm test slip to verify alignment`}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <button type="button" onClick={() => handleSave()} className="cb-btn cb-btn-sm">
                  <Save className="h-4 w-4" />
                  {isRtl ? 'حفظ الاسم' : 'Save'}
                </button>
              )}
              <button type="button" onClick={handleTestThermalPrint} className="cb-btn cb-btn-sport cb-btn-sm">
                <Printer className="h-4 w-4" />
                {isRtl ? 'اختبار الطباعة' : 'Test Print'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. SECURITY & SYSTEM TAB */}
      {tab === 'security' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="cb-pane space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--cb-text)]">
                  {isRtl ? 'حسابات الموظفين والصلاحيات' : 'Staff Accounts & Roles'}
                </h3>
                <p className="cb-faint text-xs">{isRtl ? 'تغيير رمز PIN وإدارة المدير / الاستقبال' : 'Manage admin and reception PINs'}</p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setUserModal({ mode: 'create', name: '', role: 'reception', pin: '', active: 1 })}
                  className="cb-btn cb-btn-sport cb-btn-sm"
                >
                  <UserPlus className="h-4 w-4" />
                  {isRtl ? 'إضافة مستخدم' : 'Add Staff'}
                </button>
              )}
            </div>

            <div className="divide-y divide-[var(--cb-line)] rounded-xl border border-[var(--cb-line)]">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <div className="font-bold text-[var(--cb-text)]">{u.name}</div>
                    <div className="cb-faint text-xs">
                      {u.role === 'admin' ? (isRtl ? 'مدير الصالة' : 'Admin') : isRtl ? 'الاستقبال' : 'Reception'}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        setUserModal({ mode: 'edit', id: u.id, name: u.name, role: u.role, pin: '', active: u.active })
                      }
                      className="cb-btn cb-btn-sm"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      {isRtl ? 'تعديل / PIN' : 'Edit / PIN'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="cb-pane space-y-4 p-5 sm:p-6">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--cb-text)]">
                {isRtl ? 'النسخ الاحتياطي وتصدير البيانات' : 'Backup & Data Export'}
              </h3>
              <p className="cb-faint text-xs">
                {isRtl ? 'حمّل نسخة JSON كاملة من المشتركين والفواتير والمخزون والإعدادات' : 'Download full JSON snapshot locally'}
              </p>
            </div>

            <div className="space-y-2.5">
              <button type="button" onClick={handleExportBackup} className="cb-btn cb-btn-ink w-full justify-center">
                <Download className="h-4 w-4" />
                {isRtl ? 'تصدير نسخة احتياطية كاملة (JSON)' : 'Export Full Backup (JSON)'}
              </button>
              {isAdmin && (
                <label className="cb-btn w-full cursor-pointer justify-center">
                  <Upload className="h-4 w-4" />
                  {isRtl ? 'استيراد نسخة احتياطية (JSON)' : 'Import Backup (JSON)'}
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      handleSelectImportFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
              <button
                type="button"
                onClick={async () => {
                  const res = await window.api.backup.createNow(form.backup_dir || undefined);
                  toast(isRtl ? `تم حفظ النسخة: ${res.path}` : `Saved: ${res.path}`);
                }}
                className="cb-btn w-full justify-center"
              >
                <DatabaseBackup className="h-4 w-4" />
                {isRtl ? 'إنشاء نسخة فورية' : 'Create Snapshot Now'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Import Backup Preview & Confirmation Modal */}
      {importPreview && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-4">
          <div className="cb-float w-full max-w-md space-y-4 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {isRtl ? 'معاينة وتأكيد استعادة النسخة' : 'Confirm Backup Restore'}
              </h3>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="cb-muted text-xs">
              {isRtl
                ? 'تم التحقق من سلامة الملف. سيؤدي التأكيد إلى استبدال البيانات المحلية بمحتويات النسخة التالية:'
                : 'File validated. Restoring will replace local data with:'}
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="cb-well rounded-lg px-3 py-2">
                {isRtl ? 'المشتركون' : 'Members'}: <strong className="tabular-nums">{importPreview.summary.membersCount}</strong>
              </div>
              <div className="cb-well rounded-lg px-3 py-2">
                {isRtl ? 'الفواتير' : 'Invoices'}: <strong className="tabular-nums">{importPreview.summary.invoicesCount}</strong>
              </div>
              <div className="cb-well rounded-lg px-3 py-2">
                {isRtl ? 'المدربون' : 'Coaches'}: <strong className="tabular-nums">{importPreview.summary.coachesCount}</strong>
              </div>
              <div className="cb-well rounded-lg px-3 py-2">
                {isRtl ? 'الحصص' : 'Classes'}: <strong className="tabular-nums">{importPreview.summary.classesCount}</strong>
              </div>
              <div className="cb-well rounded-lg px-3 py-2">
                {isRtl ? 'القياسات' : 'Metrics'}: <strong className="tabular-nums">{importPreview.summary.metricsCount}</strong>
              </div>
              <div className="cb-well rounded-lg px-3 py-2">
                {isRtl ? 'المناوبات' : 'Shifts'}: <strong className="tabular-nums">{importPreview.summary.shiftsCount}</strong>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setImportPreview(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="button" onClick={handleConfirmImport} className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تأكيد الاستعادة الآن' : 'Restore Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Staff Add/Edit Modal */}
      {userModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleSaveUser} className="cb-float w-full max-w-md space-y-4 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {userModal.mode === 'create'
                  ? isRtl
                    ? 'إضافة موظف جديد'
                    : 'Add New Staff'
                  : isRtl
                    ? 'تعديل المستخدم / PIN'
                    : 'Edit User / PIN'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModal(null)}
                className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الاسم' : 'Name'}</label>
              <input
                type="text"
                required
                value={userModal.name}
                onChange={(e) => setUserModal({ ...userModal, name: e.target.value })}
                className="cb-input"
              />
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'الصلاحية' : 'Role'}</label>
              <select
                value={userModal.role}
                onChange={(e) => setUserModal({ ...userModal, role: e.target.value as UserRole })}
                className="cb-input"
              >
                <option value="admin">{isRtl ? 'مدير النظام' : 'Admin'}</option>
                <option value="reception">{isRtl ? 'موظف استقبال' : 'Reception'}</option>
              </select>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">
                {userModal.mode === 'create'
                  ? isRtl
                    ? 'الرمز السري (4 أرقام على الأقل)'
                    : 'PIN (4+ digits)'
                  : isRtl
                    ? 'رمز جديد (اتركه فارغاً للاحتفاظ بالحالي)'
                    : 'New PIN (optional)'}
              </label>
              <input
                type="password"
                dir="ltr"
                required={userModal.mode === 'create'}
                value={userModal.pin}
                onChange={(e) => setUserModal({ ...userModal, pin: e.target.value.replace(/\D/g, '') })}
                className="cb-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setUserModal(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
