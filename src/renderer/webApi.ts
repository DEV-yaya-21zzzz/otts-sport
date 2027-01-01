import { buildMemberCardHtml, buildThermalReceiptHtml } from '../main/services/printTemplates';
import { findActiveFreezeForMember } from './utils/gymOpsEngine';
import { loadGymOps } from './utils/gymOpsStore';
import type {
  ActiveSubscriptionSummary,
  AppSettings,
  CheckInResult,
  CreatePosSaleInput,
  DashboardSummary,
  DayCloseSummary,
  GymApi,
  Invoice,
  InvoiceItem,
  Member,
  Plan,
  Product,
  RenewSubscriptionInput,
  User,
  UserRole,
  Visit,
} from '../shared/types';

const STORAGE_KEY = 'otts_gym_pro_web_db_v1';
const SESSION_KEY = 'otts_gym_pro_web_session_v1';

interface StoredUser extends User {
  pin_hash: string;
}

interface StoredSubscription {
  id: number;
  member_id: number;
  plan_id: number;
  invoice_id: number;
  sessions_total: number | null;
  max_sessions_per_day: number | null;
  price_paid: number;
  starts_on: string;
  ends_on: string;
  status: 'active' | 'cancelled';
}

interface StoredVisit {
  id: number;
  member_id: number;
  subscription_id: number;
  checked_in_at: string;
  voided: number;
  voided_by: number | null;
  void_reason: string | null;
}

interface StoredProduct {
  id: number;
  name: string;
  category: string | null;
  barcode: string | null;
  sale_price: number;
  cost_price: number;
  min_stock: number;
  active: number;
}

interface StoredStockMove {
  id: number;
  product_id: number;
  qty: number;
  reason: 'purchase' | 'sale' | 'adjust' | 'void';
  invoice_id: number | null;
  created_at: string;
}

interface StoredInvoiceItem extends InvoiceItem {
  id: number;
  invoice_id: number;
}

interface StoredInvoice {
  id: number;
  number: string;
  member_id: number | null;
  user_id: number;
  subtotal: number;
  discount_amount: number;
  discount_products?: number;
  discount_sessions?: number;
  discount_services?: number;
  points_redeemed: number;
  points_earned: number;
  total: number;
  paid_amount: number;
  credit_amount: number;
  payment_method: 'cash' | 'credit' | 'mixed';
  status: 'paid' | 'void';
  voided_by: number | null;
  void_reason: string | null;
  voided_at: string | null;
  created_at: string;
}

interface StoredMember {
  id: number;
  code: string;
  full_name: string;
  phone: string | null;
  photo_path: string | null;
  loyalty_points: number;
  credit_balance: number;
  created_at: string;
  archived: number;
}

interface WebDatabase {
  seq: {
    users: number;
    members: number;
    plans: number;
    subscriptions: number;
    visits: number;
    products: number;
    stock_moves: number;
    invoices: number;
    invoice_items: number;
  };
  users: StoredUser[];
  members: StoredMember[];
  plans: Plan[];
  subscriptions: StoredSubscription[];
  visits: StoredVisit[];
  products: StoredProduct[];
  stock_moves: StoredStockMove[];
  invoices: StoredInvoice[];
  invoice_items: StoredInvoiceItem[];
  settings: AppSettings;
}

const DEFAULT_SETTINGS: AppSettings = {
  gym_name: 'OTTS Iron Gym',
  gym_phone: '0550 00 00 00',
  gym_address: 'الجزائر',
  receipt_footer: 'شكراً لثقتكم — نتمنى لكم حصة تدريبية موفقة',
  duplicate_scan_minutes: 2,
  active_window_hours: 3,
  warning_sessions_threshold: 2,
  loyalty_enabled: true,
  loyalty_dzd_per_point: 100,
  loyalty_point_value_dzd: 5,
  credit_enabled: false,
  backup_dir: 'browser-download',
  last_seen_timestamp: '',
  printer_name: '',
  single_session_price: 200,
  card_fee_price: 150,
};

function utcNow(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function utcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function generateMemberCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = 'OTTS-';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function formatInvoiceNumber(dateUtc: string, sequence: number): string {
  const compact = dateUtc.slice(0, 10).replace(/-/g, '');
  return `INV-${compact}-${String(sequence).padStart(4, '0')}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value: string): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const encoded = new TextEncoder().encode(value);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }
  // Fallback non-cryptographic digest for insecure contexts without SubtleCrypto
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

async function hashPin(pin: string): Promise<string> {
  const saltBytes = new Uint8Array(12);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const derived = await sha256Hex(`${salt}:${pin}`);
  return `${salt}:${derived}`;
}

async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  const [salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  const derived = await sha256Hex(`${salt}:${pin}`);
  if (derived.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < derived.length; i++) {
    diff |= derived.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

async function createSeedDatabase(): Promise<WebDatabase> {
  const now = utcNow();
  const [adminHash, receptionHash] = await Promise.all([hashPin('1234'), hashPin('0000')]);
  return {
    seq: {
      users: 2,
      members: 0,
      plans: 3,
      subscriptions: 0,
      visits: 0,
      products: 4,
      stock_moves: 4,
      invoices: 0,
      invoice_items: 0,
    },
    users: [
      { id: 1, name: 'المدير', role: 'admin', pin_hash: adminHash, active: 1 },
      { id: 2, name: 'الاستقبال', role: 'reception', pin_hash: receptionHash, active: 1 },
    ],
    members: [],
    plans: [
      { id: 1, name: 'اشتراك اقتصادي — 12 حصة', price: 1200, sessions: 12, validity_days: 30, max_sessions_per_day: 1, expire_unused: 1, active: 1 },
      { id: 2, name: 'اشتراك قياسي — 16 حصة', price: 1500, sessions: 16, validity_days: 30, max_sessions_per_day: 1, expire_unused: 1, active: 1 },
      { id: 3, name: 'اشتراك مفتوح شهري (VIP)', price: 2000, sessions: null, validity_days: 30, max_sessions_per_day: 2, expire_unused: 1, active: 1 },
    ],
    subscriptions: [],
    visits: [],
    products: [
      { id: 1, name: 'ماء معدني 0.5 لتر', category: 'مشروبات', barcode: '613000100001', sale_price: 50, cost_price: 25, min_stock: 20, active: 1 },
      { id: 2, name: 'مشروب طاقة 250 مل', category: 'مشروبات', barcode: '613000100002', sale_price: 200, cost_price: 130, min_stock: 12, active: 1 },
      { id: 3, name: 'سكوب واي بروتين', category: 'مكملات', barcode: '613000100003', sale_price: 350, cost_price: 220, min_stock: 10, active: 1 },
      { id: 4, name: 'بار بروتين شوكولاتة', category: 'سناك', barcode: '613000100004', sale_price: 300, cost_price: 190, min_stock: 8, active: 1 },
    ],
    stock_moves: [
      { id: 1, product_id: 1, qty: 48, reason: 'purchase', invoice_id: null, created_at: now },
      { id: 2, product_id: 2, qty: 24, reason: 'purchase', invoice_id: null, created_at: now },
      { id: 3, product_id: 3, qty: 20, reason: 'purchase', invoice_id: null, created_at: now },
      { id: 4, product_id: 4, qty: 15, reason: 'purchase', invoice_id: null, created_at: now },
    ],
    invoices: [],
    invoice_items: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

let memoryDb: WebDatabase | null = null;
let initPromise: Promise<WebDatabase> | null = null;

async function getDb(): Promise<WebDatabase> {
  if (memoryDb) return memoryDb;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as WebDatabase;
          if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
            memoryDb = parsed;
            return memoryDb;
          }
        }
      } catch {
        // ignore corrupted storage
      }
      memoryDb = await createSeedDatabase();
      saveDb(memoryDb);
      return memoryDb;
    })();
  }
  return initPromise;
}

function saveDb(db: WebDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

function toPublicUser(u: StoredUser): User {
  return { id: u.id, name: u.name, role: u.role, active: u.active };
}

function loadSessionUser(db: WebDatabase): User | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const id = Number(raw);
    const found = db.users.find((u) => u.id === id && u.active === 1);
    return found ? toPublicUser(found) : null;
  } catch {
    return null;
  }
}

function saveSessionUser(user: User | null): void {
  try {
    if (user) localStorage.setItem(SESSION_KEY, String(user.id));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

function getActiveSubscriptionSummary(
  db: WebDatabase,
  memberId: number,
  refDate = utcDate()
): ActiveSubscriptionSummary | null {
  const candidates = db.subscriptions
    .filter((s) => s.member_id === memberId && s.status === 'active' && s.ends_on >= refDate)
    .sort((a, b) => a.ends_on.localeCompare(b.ends_on) || a.id - b.id);

  for (const sub of candidates) {
    const plan = db.plans.find((p) => p.id === sub.plan_id);
    if (!plan) continue;
    const subVisits = db.visits.filter((v) => v.subscription_id === sub.id && v.voided === 0);
    const used = subVisits.length;
    const todayCount = subVisits.filter((v) => v.checked_in_at.slice(0, 10) === refDate).length;
    const remaining = sub.sessions_total === null ? null : Math.max(0, sub.sessions_total - used);
    if (remaining === null || remaining > 0) {
      return {
        id: sub.id,
        plan_id: sub.plan_id,
        plan_name: plan.name,
        sessions_total: sub.sessions_total,
        sessions_used: used,
        sessions_remaining: remaining,
        max_sessions_per_day: sub.max_sessions_per_day,
        sessions_today: todayCount,
        starts_on: sub.starts_on,
        ends_on: sub.ends_on,
        price_paid: sub.price_paid,
      };
    }
  }
  return null;
}

function enrichMember(db: WebDatabase, m: StoredMember): Member {
  return { ...m, active_sub: getActiveSubscriptionSummary(db, m.id) };
}

function enrichInvoice(db: WebDatabase, inv: StoredInvoice, withItems = false): Invoice {
  const member = inv.member_id ? db.members.find((m) => m.id === inv.member_id) : undefined;
  const user = db.users.find((u) => u.id === inv.user_id);
  const voidedBy = inv.voided_by ? db.users.find((u) => u.id === inv.voided_by) : undefined;
  const out: Invoice = {
    ...inv,
    member_name: member?.full_name ?? null,
    user_name: user?.name ?? '',
    voided_by_name: voidedBy?.name ?? null,
  };
  if (withItems) {
    out.items = db.invoice_items
      .filter((ii) => ii.invoice_id === inv.id)
      .map(({ id, product_id, plan_id, kind, label, qty, unit_price }) => ({
        id,
        product_id,
        plan_id,
        kind,
        label,
        qty,
        unit_price,
      }));
  }
  return out;
}

function listProductsInternal(db: WebDatabase, includeInactive = false): Product[] {
  return db.products
    .filter((p) => includeInactive || p.active === 1)
    .map((p) => ({
      ...p,
      stock_qty: db.stock_moves.filter((sm) => sm.product_id === p.id).reduce((acc, sm) => acc + sm.qty, 0),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function nextInvoiceNumber(db: WebDatabase): string {
  const today = utcDate();
  const count = db.invoices.filter((i) => i.created_at.slice(0, 10) === today).length;
  return formatInvoiceNumber(today, count + 1);
}

function getDayCloseInternal(db: WebDatabase, date = utcDate()): DayCloseSummary {
  const dayInvoices = db.invoices.filter((i) => i.created_at.slice(0, 10) === date);
  const paidInvoices = dayInvoices.filter((i) => i.status === 'paid');
  const paidIds = new Set(paidInvoices.map((i) => i.id));
  const paidItems = db.invoice_items.filter((ii) => paidIds.has(ii.invoice_id));

  const posRev = paidItems
    .filter((ii) => ii.kind !== 'subscription' && (ii.product_id !== null || ii.kind === 'session' || ii.kind === 'service' || ii.kind === 'card'))
    .reduce((sum, ii) => sum + ii.qty * ii.unit_price, 0);
  const subRev = paidItems
    .filter((ii) => ii.kind === 'subscription' || (ii.product_id === null && !ii.kind))
    .reduce((sum, ii) => sum + ii.qty * ii.unit_price, 0);

  return {
    date,
    invoice_count: paidInvoices.length,
    void_count: dayInvoices.filter((i) => i.status === 'void').length,
    cash_total: paidInvoices.reduce((s, i) => s + i.paid_amount, 0),
    credit_total: paidInvoices.reduce((s, i) => s + i.credit_amount, 0),
    discounts_total: paidInvoices.reduce((s, i) => s + i.discount_amount, 0),
    gross_total: paidInvoices.reduce((s, i) => s + i.total, 0),
    subscriptions_revenue: subRev,
    pos_revenue: posRev,
  };
}

function listRecentVisitsInternal(db: WebDatabase, limit = 25): Visit[] {
  return [...db.visits]
    .sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at) || b.id - a.id)
    .slice(0, limit)
    .map((v) => {
      const m = db.members.find((x) => x.id === v.member_id);
      const s = db.subscriptions.find((x) => x.id === v.subscription_id);
      const p = s ? db.plans.find((x) => x.id === s.plan_id) : undefined;
      return {
        ...v,
        member_name: m?.full_name,
        member_code: m?.code,
        plan_name: p?.name,
      };
    });
}

function uniqueMemberCode(db: WebDatabase): string {
  let code = generateMemberCode();
  while (db.members.some((m) => m.code === code)) {
    code = generateMemberCode();
  }
  return code;
}

export function createWebGymApi(): GymApi {
  let currentUser: User | null = null;
  let sessionLoaded = false;

  const ensureSession = async (db: WebDatabase): Promise<User | null> => {
    if (!sessionLoaded) {
      currentUser = loadSessionUser(db);
      sessionLoaded = true;
    }
    return currentUser;
  };

  const requireAuth = async (db: WebDatabase): Promise<User> => {
    const u = await ensureSession(db);
    if (!u) throw new Error('يجب تسجيل الدخول أولاً');
    return u;
  };

  const requireAdmin = async (db: WebDatabase): Promise<User> => {
    const u = await requireAuth(db);
    if (u.role !== 'admin') throw new Error('هذا الإجراء متاح للمدير فقط');
    return u;
  };

  return {
    auth: {
      getUsers: async () => {
        const db = await getDb();
        return db.users.map(toPublicUser).sort((a, b) => a.id - b.id);
      },
      getSession: async () => {
        const db = await getDb();
        return ensureSession(db);
      },
      login: async (userId: number, pin: string) => {
        const db = await getDb();
        const found = db.users.find((u) => u.id === userId && u.active === 1);
        if (!found) return { ok: false, error: 'الرمز السري غير صحيح' };
        const valid = await verifyPin(pin, found.pin_hash);
        if (!valid) return { ok: false, error: 'الرمز السري غير صحيح' };
        currentUser = toPublicUser(found);
        sessionLoaded = true;
        saveSessionUser(currentUser);
        return { ok: true, user: currentUser };
      },
      logout: async () => {
        currentUser = null;
        sessionLoaded = true;
        saveSessionUser(null);
      },
      createUser: async (data: { name: string; role: UserRole; pin: string }) => {
        const db = await getDb();
        await requireAdmin(db);
        if (!data.name.trim()) throw new Error('الاسم مطلوب');
        if (data.pin.length < 4) throw new Error('الرمز السري يجب أن يكون 4 أرقام على الأقل');
        const id = ++db.seq.users;
        const user: StoredUser = {
          id,
          name: data.name.trim(),
          role: data.role,
          pin_hash: await hashPin(data.pin),
          active: 1,
        };
        db.users.push(user);
        saveDb(db);
        return toPublicUser(user);
      },
      updateUser: async (data: { id: number; name: string; role: UserRole; active: number; pin?: string }) => {
        const db = await getDb();
        await requireAdmin(db);
        const found = db.users.find((u) => u.id === data.id);
        if (!found) throw new Error('المستخدم غير موجود');
        if (data.pin && data.pin.length > 0) {
          if (data.pin.length < 4) throw new Error('الرمز السري يجب أن يكون 4 أرقام على الأقل');
          found.pin_hash = await hashPin(data.pin);
        }
        found.name = data.name.trim();
        found.role = data.role;
        found.active = data.active ? 1 : 0;
        saveDb(db);
      },
    },

    dashboard: {
      getSummary: async (): Promise<DashboardSummary> => {
        const db = await getDb();
        await requireAuth(db);
        const now = utcNow();
        const today = utcDate();
        const clockWarning = Boolean(db.settings.last_seen_timestamp && now < db.settings.last_seen_timestamp);
        if (!clockWarning) {
          db.settings.last_seen_timestamp = now;
          saveDb(db);
        }

        const todayCheckins = db.visits.filter(
          (v) => v.voided === 0 && v.checked_in_at.slice(0, 10) === today
        ).length;
        const windowStart = new Date(Date.now() - db.settings.active_window_hours * 3600 * 1000)
          .toISOString()
          .replace('T', ' ')
          .slice(0, 19);
        const estimatedInside = new Set(
          db.visits.filter((v) => v.voided === 0 && v.checked_in_at >= windowStart).map((v) => v.member_id)
        ).size;

        const dayClose = getDayCloseInternal(db, today);
        const activeMembers = db.members
          .filter((m) => m.archived === 0)
          .map((m) => enrichMember(db, m))
          .filter((m) => Boolean(m.active_sub));
        const soonDate = addDays(today, 5);
        const expiringSoon: DashboardSummary['expiring_soon'] = [];

        for (const m of activeMembers) {
          const s = m.active_sub;
          if (!s) continue;
          if (s.sessions_remaining !== null && s.sessions_remaining <= db.settings.warning_sessions_threshold) {
            expiringSoon.push({
              member_id: m.id,
              member_name: m.full_name,
              member_code: m.code,
              plan_name: s.plan_name,
              sessions_remaining: s.sessions_remaining,
              ends_on: s.ends_on,
              reason: 'sessions',
            });
          } else if (s.ends_on <= soonDate) {
            expiringSoon.push({
              member_id: m.id,
              member_name: m.full_name,
              member_code: m.code,
              plan_name: s.plan_name,
              sessions_remaining: s.sessions_remaining,
              ends_on: s.ends_on,
              reason: 'date',
            });
          }
        }

        const lowStockCount = listProductsInternal(db).filter((p) => p.stock_qty <= p.min_stock).length;

        return {
          today_checkins: todayCheckins,
          estimated_inside: estimatedInside,
          today_revenue: dayClose.cash_total,
          today_credit: dayClose.credit_total,
          active_members: activeMembers.length,
          expiring_soon: expiringSoon.slice(0, 10),
          low_stock_count: lowStockCount,
          recent_visits: listRecentVisitsInternal(db, 12),
          clock_warning: clockWarning,
        };
      },
    },

    checkin: {
      scan: async (rawCode: string): Promise<CheckInResult> => {
        const db = await getDb();
        await requireAuth(db);
        const code = rawCode.trim().toUpperCase();
        const now = utcNow();
        const today = now.slice(0, 10);

        const member = db.members.find((m) => m.code.toUpperCase() === code && m.archived === 0);
        if (!member) {
          return {
            status: 'unknown',
            message: 'بطاقة غير معروفة — لم يتم العثور على مشترك بهذا الرمز',
            timestamp: now,
          };
        }

        const lastVisit = [...db.visits]
          .filter((v) => v.member_id === member.id && v.voided === 0)
          .sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at))[0];

        if (lastVisit) {
          const lastMs = Date.parse(`${lastVisit.checked_in_at.replace(' ', 'T')}Z`);
          const nowMs = Date.parse(`${now.replace(' ', 'T')}Z`);
          const diffMin = (nowMs - lastMs) / 60000;
          if (diffMin >= 0 && diffMin < db.settings.duplicate_scan_minutes) {
            const activeSub = getActiveSubscriptionSummary(db, member.id, today);
            return {
              status: 'duplicate',
              message: `تم تسجيل دخول ${member.full_name} قبل لحظات — سكان مكرر`,
              member: { ...member, active_sub: activeSub },
              subscription: activeSub,
              timestamp: now,
            };
          }
        }

        const sub = getActiveSubscriptionSummary(db, member.id, today);
        if (!sub) {
          return {
            status: 'denied_expired',
            message: 'لقد نفد اشتراكك — جدّد للاستفادة من خدمات القاعة',
            member: { ...member, active_sub: null },
            subscription: null,
            timestamp: now,
          };
        }

        const activeFreeze = findActiveFreezeForMember(loadGymOps().freezes, member.id, today);
        if (activeFreeze) {
          return {
            status: 'denied_frozen',
            message: `اشتراك مُجمّد حتى \u2066${activeFreeze.end_date}\u2069 — لا يتم خصم حصة (${activeFreeze.reason})`,
            member: { ...member, active_sub: sub },
            subscription: sub,
            timestamp: now,
          };
        }

        if (sub.max_sessions_per_day !== null && sub.sessions_today >= sub.max_sessions_per_day) {
          return {
            status: 'denied_daily_limit',
            message: `تجاوزت الحد اليومي لهذا الاشتراك (${sub.max_sessions_per_day} حصة في اليوم)`,
            member: { ...member, active_sub: sub },
            subscription: sub,
            timestamp: now,
          };
        }

        const visitId = ++db.seq.visits;
        db.visits.push({
          id: visitId,
          member_id: member.id,
          subscription_id: sub.id,
          checked_in_at: now,
          voided: 0,
          voided_by: null,
          void_reason: null,
        });
        saveDb(db);

        const updatedSub: ActiveSubscriptionSummary = {
          ...sub,
          sessions_used: sub.sessions_used + 1,
          sessions_today: sub.sessions_today + 1,
          sessions_remaining: sub.sessions_remaining === null ? null : sub.sessions_remaining - 1,
        };
        const isWarning =
          updatedSub.sessions_remaining !== null &&
          updatedSub.sessions_remaining <= db.settings.warning_sessions_threshold;

        return {
          status: isWarning ? 'warning' : 'allowed',
          message: isWarning
            ? updatedSub.sessions_remaining === 0
              ? 'دخول مقبول — هذه آخر حصة في اشتراكك، يُنصح بالتجديد'
              : `دخول مقبول — تنبيه: بقيت ${updatedSub.sessions_remaining} حصص فقط`
            : 'دخول مقبول — حصة تدريبية موفقة',
          member: { ...member, active_sub: updatedSub },
          subscription: updatedSub,
          visit_id: visitId,
          timestamp: now,
        };
      },
      voidVisit: async (visitId: number, reason: string) => {
        const db = await getDb();
        const admin = await requireAdmin(db);
        const visit = db.visits.find((v) => v.id === visitId);
        if (!visit) throw new Error('الزيارة غير موجودة');
        visit.voided = 1;
        visit.voided_by = admin.id;
        visit.void_reason = reason.trim() || 'إلغاء يدوي';
        saveDb(db);
      },
      listRecent: async (limit = 25) => {
        const db = await getDb();
        await requireAuth(db);
        return listRecentVisitsInternal(db, limit);
      },
    },

    members: {
      list: async (filter) => {
        const db = await getDb();
        await requireAuth(db);
        const q = filter?.search?.trim().toLowerCase() ?? '';
        const list = db.members
          .filter((m) => {
            if (m.archived !== 0) return false;
            if (!q) return true;
            return (
              m.full_name.toLowerCase().includes(q) ||
              m.code.toLowerCase().includes(q) ||
              (m.phone ?? '').toLowerCase().includes(q)
            );
          })
          .sort((a, b) => b.id - a.id)
          .map((m) => enrichMember(db, m));

        if (filter?.status === 'active') return list.filter((m) => Boolean(m.active_sub));
        if (filter?.status === 'expired') return list.filter((m) => !m.active_sub);
        return list;
      },
      get: async (id: number) => {
        const db = await getDb();
        await requireAuth(db);
        const m = db.members.find((x) => x.id === id);
        if (!m) return null;
        const member = enrichMember(db, m);
        const visits: Visit[] = db.visits
          .filter((v) => v.member_id === id)
          .sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at))
          .slice(0, 50)
          .map((v) => {
            const s = db.subscriptions.find((x) => x.id === v.subscription_id);
            const p = s ? db.plans.find((x) => x.id === s.plan_id) : undefined;
            return { ...v, plan_name: p?.name };
          });
        const today = utcDate();
        const subscriptions: ActiveSubscriptionSummary[] = db.subscriptions
          .filter((s) => s.member_id === id)
          .sort((a, b) => b.id - a.id)
          .map((sub) => {
            const p = db.plans.find((x) => x.id === sub.plan_id);
            const subVisits = db.visits.filter((v) => v.subscription_id === sub.id && v.voided === 0);
            const used = subVisits.length;
            const td = subVisits.filter((v) => v.checked_in_at.slice(0, 10) === today).length;
            return {
              id: sub.id,
              plan_id: sub.plan_id,
              plan_name: p?.name ?? '',
              sessions_total: sub.sessions_total,
              sessions_used: used,
              sessions_remaining: sub.sessions_total === null ? null : Math.max(0, sub.sessions_total - used),
              max_sessions_per_day: sub.max_sessions_per_day,
              sessions_today: td,
              starts_on: sub.starts_on,
              ends_on: sub.ends_on,
              price_paid: sub.price_paid,
            };
          });
        const invoices = db.invoices
          .filter((i) => i.member_id === id)
          .sort((a, b) => b.id - a.id)
          .slice(0, 30)
          .map((i) => enrichInvoice(db, i));
        return { member, visits, subscriptions, invoices };
      },
      create: async (data) => {
        const db = await getDb();
        await requireAuth(db);
        if (!data.full_name.trim()) throw new Error('اسم المشترك مطلوب');
        const member: StoredMember = {
          id: ++db.seq.members,
          code: uniqueMemberCode(db),
          full_name: data.full_name.trim(),
          phone: data.phone?.trim() || null,
          photo_path: data.photo_path || null,
          loyalty_points: 0,
          credit_balance: 0,
          created_at: utcNow(),
          archived: 0,
        };
        db.members.push(member);
        saveDb(db);
        return { ...member, active_sub: null };
      },
      update: async (data) => {
        const db = await getDb();
        await requireAuth(db);
        const m = db.members.find((x) => x.id === data.id);
        if (!m) throw new Error('المشترك غير موجود');
        m.full_name = data.full_name.trim();
        m.phone = data.phone?.trim() || null;
        m.photo_path = data.photo_path ?? null;
        m.archived = data.archived ? 1 : 0;
        saveDb(db);
        return enrichMember(db, m);
      },
      regenerateCode: async (id: number) => {
        const db = await getDb();
        await requireAdmin(db);
        const m = db.members.find((x) => x.id === id);
        if (!m) throw new Error('المشترك غير موجود');
        const code = uniqueMemberCode(db);
        m.code = code;
        saveDb(db);
        return code;
      },
      settleCredit: async (memberId: number, amount: number) => {
        const db = await getDb();
        const user = await requireAuth(db);
        if (amount <= 0) throw new Error('المبلغ يجب أن يكون أكبر من 0');
        const m = db.members.find((x) => x.id === memberId);
        if (!m) throw new Error('المشترك غير موجود');
        const paid = Math.min(Math.round(amount), m.credit_balance);
        if (paid <= 0) throw new Error('لا يوجد دين مسجل على هذا المشترك');

        m.credit_balance -= paid;
        const invId = ++db.seq.invoices;
        db.invoices.push({
          id: invId,
          number: nextInvoiceNumber(db),
          member_id: m.id,
          user_id: user.id,
          subtotal: paid,
          discount_amount: 0,
          points_redeemed: 0,
          points_earned: 0,
          total: paid,
          paid_amount: paid,
          credit_amount: 0,
          payment_method: 'cash',
          status: 'paid',
          voided_by: null,
          void_reason: null,
          voided_at: null,
          created_at: utcNow(),
        });
        db.invoice_items.push({
          id: ++db.seq.invoice_items,
          invoice_id: invId,
          product_id: null,
          label: 'تسديد دين (كريدي)',
          qty: 1,
          unit_price: paid,
        });
        saveDb(db);
        return enrichMember(db, m);
      },
    },

    plans: {
      list: async (includeInactive = false) => {
        const db = await getDb();
        await requireAuth(db);
        return db.plans
          .filter((p) => includeInactive || p.active === 1)
          .sort((a, b) => a.price - b.price || a.id - b.id);
      },
      create: async (data) => {
        const db = await getDb();
        await requireAdmin(db);
        if (!data.name.trim()) throw new Error('اسم الفئة مطلوب');
        const plan: Plan = {
          id: ++db.seq.plans,
          name: data.name.trim(),
          price: Math.max(0, Math.round(data.price)),
          sessions: data.sessions && data.sessions > 0 ? Math.round(data.sessions) : null,
          validity_days: Math.max(1, Math.round(data.validity_days)),
          max_sessions_per_day:
            data.max_sessions_per_day && data.max_sessions_per_day > 0 ? Math.round(data.max_sessions_per_day) : null,
          expire_unused: data.expire_unused ? 1 : 0,
          active: 1,
        };
        db.plans.push(plan);
        saveDb(db);
        return plan;
      },
      update: async (data) => {
        const db = await getDb();
        await requireAdmin(db);
        const plan = db.plans.find((p) => p.id === data.id);
        if (!plan) throw new Error('فئة الاشتراك غير موجودة');
        plan.name = data.name.trim();
        plan.price = Math.max(0, Math.round(data.price));
        plan.sessions = data.sessions && data.sessions > 0 ? Math.round(data.sessions) : null;
        plan.validity_days = Math.max(1, Math.round(data.validity_days));
        plan.max_sessions_per_day =
          data.max_sessions_per_day && data.max_sessions_per_day > 0 ? Math.round(data.max_sessions_per_day) : null;
        plan.expire_unused = data.expire_unused ? 1 : 0;
        plan.active = data.active ? 1 : 0;
        saveDb(db);
        return plan;
      },
    },

    subscriptions: {
      renew: async (input: RenewSubscriptionInput) => {
        const db = await getDb();
        const user = await requireAuth(db);
        const member = db.members.find((m) => m.id === input.member_id);
        if (!member) throw new Error('المشترك غير موجود');
        const plan = db.plans.find((p) => p.id === input.plan_id && p.active === 1);
        if (!plan) throw new Error('فئة الاشتراك غير موجودة');

        const subtotal = plan.price;
        const discount = Math.min(subtotal, Math.max(0, Math.round(input.discount_amount ?? 0)));
        const total = subtotal - discount;
        const method = input.payment_method ?? 'cash';

        if ((method === 'credit' || method === 'mixed') && !db.settings.credit_enabled) {
          throw new Error('ميزة البيع بالكريدي غير مفعّلة في الإعدادات');
        }

        let paid = total;
        let credit = 0;
        if (method === 'credit') {
          paid = 0;
          credit = total;
        } else if (method === 'mixed') {
          paid = Math.min(total, Math.max(0, Math.round(input.paid_amount ?? 0)));
          credit = total - paid;
        }

        const invId = ++db.seq.invoices;
        const inv: StoredInvoice = {
          id: invId,
          number: nextInvoiceNumber(db),
          member_id: member.id,
          user_id: user.id,
          subtotal,
          discount_amount: discount,
          points_redeemed: 0,
          points_earned: 0,
          total,
          paid_amount: paid,
          credit_amount: credit,
          payment_method: method,
          status: 'paid',
          voided_by: null,
          void_reason: null,
          voided_at: null,
          created_at: utcNow(),
        };
        db.invoices.push(inv);
        db.invoice_items.push({
          id: ++db.seq.invoice_items,
          invoice_id: invId,
          product_id: null,
          label: `اشتراك: ${plan.name}`,
          qty: 1,
          unit_price: plan.price,
        });
        const startsOn = utcDate();
        db.subscriptions.push({
          id: ++db.seq.subscriptions,
          member_id: member.id,
          plan_id: plan.id,
          invoice_id: invId,
          sessions_total: plan.sessions,
          max_sessions_per_day: plan.max_sessions_per_day,
          price_paid: total,
          starts_on: startsOn,
          ends_on: addDays(startsOn, plan.validity_days),
          status: 'active',
        });
        if (credit > 0) member.credit_balance += credit;
        saveDb(db);
        return enrichInvoice(db, inv, true);
      },
      extendEndDate: async (subscriptionId: number, newEndsOn: string) => {
        const db = await getDb();
        await requireAuth(db);
        const sub = db.subscriptions.find((s) => s.id === subscriptionId);
        if (!sub) throw new Error('الاشتراك غير موجود');
        sub.ends_on = newEndsOn.slice(0, 10);
        saveDb(db);
      },
      transfer: async (subscriptionId: number, toMemberId: number) => {
        const db = await getDb();
        await requireAdmin(db);
        const sub = db.subscriptions.find((s) => s.id === subscriptionId);
        if (!sub) throw new Error('الاشتراك غير موجود');
        const target = db.members.find((m) => m.id === toMemberId && m.archived === 0);
        if (!target) throw new Error('المشترك الهدف غير موجود');
        sub.member_id = target.id;
        saveDb(db);
      },
    },

    products: {
      list: async (includeInactive = false) => {
        const db = await getDb();
        await requireAuth(db);
        return listProductsInternal(db, includeInactive);
      },
      create: async (data) => {
        const db = await getDb();
        await requireAdmin(db);
        if (!data.name.trim()) throw new Error('اسم المنتج مطلوب');
        const id = ++db.seq.products;
        db.products.push({
          id,
          name: data.name.trim(),
          category: data.category?.trim() || null,
          barcode: data.barcode?.trim() || null,
          sale_price: Math.max(0, Math.round(data.sale_price)),
          cost_price: Math.max(0, Math.round(data.cost_price)),
          min_stock: Math.max(0, Math.round(data.min_stock)),
          active: 1,
        });
        if (data.initial_stock && data.initial_stock > 0) {
          db.stock_moves.push({
            id: ++db.seq.stock_moves,
            product_id: id,
            qty: Math.round(data.initial_stock),
            reason: 'purchase',
            invoice_id: null,
            created_at: utcNow(),
          });
        }
        saveDb(db);
        return listProductsInternal(db, true).find((p) => p.id === id)!;
      },
      update: async (data) => {
        const db = await getDb();
        await requireAdmin(db);
        const p = db.products.find((x) => x.id === data.id);
        if (!p) throw new Error('المنتج غير موجود');
        p.name = data.name.trim();
        p.category = data.category?.trim() || null;
        p.barcode = data.barcode?.trim() || null;
        p.sale_price = Math.max(0, Math.round(data.sale_price));
        p.cost_price = Math.max(0, Math.round(data.cost_price));
        p.min_stock = Math.max(0, Math.round(data.min_stock));
        p.active = data.active ? 1 : 0;
        saveDb(db);
        return listProductsInternal(db, true).find((x) => x.id === data.id)!;
      },
      addStockMove: async (data) => {
        const db = await getDb();
        await requireAuth(db);
        if (data.qty === 0) throw new Error('الكمية يجب أن لا تساوي 0');
        db.stock_moves.push({
          id: ++db.seq.stock_moves,
          product_id: data.product_id,
          qty: Math.round(data.qty),
          reason: data.reason,
          invoice_id: null,
          created_at: utcNow(),
        });
        saveDb(db);
      },
      getByBarcode: async (barcode: string) => {
        const db = await getDb();
        await requireAuth(db);
        const b = barcode.trim();
        return listProductsInternal(db, false).find((p) => p.barcode === b) ?? null;
      },
    },

    pos: {
      createSale: async (input: CreatePosSaleInput) => {
        const db = await getDb();
        const user = await requireAuth(db);
        if (!input.items.length) throw new Error('السلة فارغة');

        if ((input.payment_method === 'credit' || input.payment_method === 'mixed') && !db.settings.credit_enabled) {
          throw new Error('ميزة البيع بالكريدي غير مفعّلة في الإعدادات');
        }
        if ((input.payment_method === 'credit' || input.payment_method === 'mixed') && !input.member_id) {
          throw new Error('يجب اختيار مشترك لتسجيل بيع بالكريدي');
        }

        const member = input.member_id ? db.members.find((m) => m.id === input.member_id) : undefined;
        if (input.member_id && !member) throw new Error('المشترك غير موجود');

        const hasSubscription = input.items.some((item) => item.kind === 'subscription');
        if (hasSubscription && !member) {
          throw new Error('يجب تمرير بطاقة مشترك أو اختياره لتفعيل الاشتراك');
        }

        let productsSubtotal = 0;
        let sessionsSubtotal = 0;
        let servicesSubtotal = 0;
        const lines: Array<{
          kind: 'product' | 'session' | 'service' | 'subscription' | 'card';
          product_id: number | null;
          plan_id: number | null;
          label: string;
          qty: number;
          unit_price: number;
        }> = [];
        const plansToActivate: Array<{ plan: Plan; qty: number }> = [];

        for (const item of input.items) {
          const qty = Math.round(item.qty);
          if (qty <= 0) throw new Error('كمية غير صالحة');
          const kind = item.kind ?? 'product';

          if (kind === 'product') {
            if (!item.product_id) throw new Error('معرّف المنتج مفقود');
            const p = db.products.find((x) => x.id === item.product_id && x.active === 1);
            if (!p) throw new Error('أحد المنتجات غير موجود');
            const price = item.unit_price !== undefined ? Math.max(0, Math.round(item.unit_price)) : p.sale_price;
            productsSubtotal += price * qty;
            lines.push({ kind: 'product', product_id: p.id, plan_id: null, label: p.name, qty, unit_price: price });
          } else if (kind === 'subscription') {
            const plan = db.plans.find((x) => x.id === item.plan_id && x.active === 1);
            if (!plan) throw new Error('فئة الاشتراك غير موجودة');
            const price = item.unit_price !== undefined ? Math.max(0, Math.round(item.unit_price)) : plan.price;
            servicesSubtotal += price * qty;
            lines.push({
              kind: 'subscription',
              product_id: null,
              plan_id: plan.id,
              label: item.label?.trim() || `اشتراك: ${plan.name}`,
              qty,
              unit_price: price,
            });
            plansToActivate.push({ plan, qty });
          } else if (kind === 'session' || kind === 'card') {
            const defaultPrice =
              kind === 'card'
                ? db.settings.card_fee_price ?? 150
                : db.settings.single_session_price ?? 200;
            const price = item.unit_price !== undefined ? Math.max(0, Math.round(item.unit_price)) : defaultPrice;
            const label =
              item.label?.trim() ||
              (kind === 'card' ? 'بطاقة الاشتراك (CR80)' : 'حصة واحدة شاملة الخدمات');
            sessionsSubtotal += price * qty;
            lines.push({ kind, product_id: null, plan_id: null, label, qty, unit_price: price });
          } else {
            const price = Math.max(0, Math.round(item.unit_price ?? 0));
            const label = item.label?.trim() || 'خدمة الصالة';
            servicesSubtotal += price * qty;
            lines.push({ kind: 'service', product_id: null, plan_id: null, label, qty, unit_price: price });
          }
        }

        const subtotal = productsSubtotal + sessionsSubtotal + servicesSubtotal;
        const hasTargeted =
          input.discount_products !== undefined ||
          input.discount_sessions !== undefined ||
          input.discount_services !== undefined;

        const discountProducts = hasTargeted
          ? Math.min(productsSubtotal, Math.max(0, Math.round(input.discount_products ?? 0)))
          : 0;
        const discountSessions = hasTargeted
          ? Math.min(sessionsSubtotal, Math.max(0, Math.round(input.discount_sessions ?? 0)))
          : 0;
        const discountServices = hasTargeted
          ? Math.min(servicesSubtotal, Math.max(0, Math.round(input.discount_services ?? 0)))
          : 0;
        const manualDiscount = hasTargeted
          ? discountProducts + discountSessions + discountServices
          : Math.min(subtotal, Math.max(0, Math.round(input.discount_amount ?? 0)));

        let pointsRedeemed = 0;
        let pointsDiscount = 0;
        if (member && db.settings.loyalty_enabled && input.redeem_points && input.redeem_points > 0) {
          const maxPointsByTotal =
            db.settings.loyalty_point_value_dzd > 0
              ? Math.floor(Math.max(0, subtotal - manualDiscount) / db.settings.loyalty_point_value_dzd)
              : 0;
          pointsRedeemed = Math.min(member.loyalty_points, Math.floor(input.redeem_points), maxPointsByTotal);
          pointsDiscount = pointsRedeemed * db.settings.loyalty_point_value_dzd;
        }

        const totalDiscount = Math.min(subtotal, manualDiscount + pointsDiscount);
        const total = subtotal - totalDiscount;

        let paid = total;
        let credit = 0;
        if (input.payment_method === 'credit') {
          paid = 0;
          credit = total;
        } else if (input.payment_method === 'mixed') {
          paid = Math.min(total, Math.max(0, Math.round(input.paid_amount ?? 0)));
          credit = total - paid;
        }

        let pointsEarned = 0;
        if (member && db.settings.loyalty_enabled && db.settings.loyalty_dzd_per_point > 0) {
          pointsEarned = Math.floor(paid / db.settings.loyalty_dzd_per_point);
        }

        const invId = ++db.seq.invoices;
        const inv: StoredInvoice = {
          id: invId,
          number: nextInvoiceNumber(db),
          member_id: member?.id ?? null,
          user_id: user.id,
          subtotal,
          discount_amount: totalDiscount,
          discount_products: discountProducts,
          discount_sessions: discountSessions,
          discount_services: discountServices,
          points_redeemed: pointsRedeemed,
          points_earned: pointsEarned,
          total,
          paid_amount: paid,
          credit_amount: credit,
          payment_method: input.payment_method,
          status: 'paid',
          voided_by: null,
          void_reason: null,
          voided_at: null,
          created_at: utcNow(),
        };
        db.invoices.push(inv);

        for (const l of lines) {
          db.invoice_items.push({
            id: ++db.seq.invoice_items,
            invoice_id: invId,
            product_id: l.product_id,
            plan_id: l.plan_id,
            kind: l.kind,
            label: l.label,
            qty: l.qty,
            unit_price: l.unit_price,
          });
          if (l.kind === 'product' && l.product_id !== null) {
            db.stock_moves.push({
              id: ++db.seq.stock_moves,
              product_id: l.product_id,
              qty: -l.qty,
              reason: 'sale',
              invoice_id: invId,
              created_at: utcNow(),
            });
          }
        }

        if (member) {
          const startsOn = utcDate();
          for (const { plan, qty } of plansToActivate) {
            for (let i = 0; i < qty; i++) {
              db.subscriptions.push({
                id: ++db.seq.subscriptions,
                member_id: member.id,
                plan_id: plan.id,
                invoice_id: invId,
                sessions_total: plan.sessions,
                max_sessions_per_day: plan.max_sessions_per_day,
                price_paid: Math.max(0, plan.price - Math.round(discountServices / Math.max(1, plansToActivate.length))),
                starts_on: startsOn,
                ends_on: addDays(startsOn, plan.validity_days),
                status: 'active',
              });
            }
          }
          member.loyalty_points = Math.max(0, member.loyalty_points - pointsRedeemed + pointsEarned);
          member.credit_balance += credit;
        }

        saveDb(db);
        return enrichInvoice(db, inv, true);
      },
    },

    invoices: {
      list: async (date = utcDate()) => {
        const db = await getDb();
        await requireAuth(db);
        return db.invoices
          .filter((i) => i.created_at.slice(0, 10) === date)
          .sort((a, b) => b.id - a.id)
          .map((i) => enrichInvoice(db, i));
      },
      get: async (id: number) => {
        const db = await getDb();
        await requireAuth(db);
        const inv = db.invoices.find((i) => i.id === id);
        return inv ? enrichInvoice(db, inv, true) : null;
      },
      void: async (id: number, reason: string) => {
        const db = await getDb();
        const admin = await requireAdmin(db);
        const inv = db.invoices.find((i) => i.id === id);
        if (!inv) throw new Error('الفاتورة غير موجودة');
        if (inv.status === 'void') throw new Error('الفاتورة ملغاة مسبقاً');

        inv.status = 'void';
        inv.voided_by = admin.id;
        inv.void_reason = reason.trim() || 'إلغاء بواسطة المدير';
        inv.voided_at = utcNow();

        const items = db.invoice_items.filter((ii) => ii.invoice_id === id && ii.product_id !== null);
        for (const item of items) {
          db.stock_moves.push({
            id: ++db.seq.stock_moves,
            product_id: item.product_id!,
            qty: item.qty,
            reason: 'void',
            invoice_id: id,
            created_at: utcNow(),
          });
        }

        for (const sub of db.subscriptions) {
          if (sub.invoice_id === id) sub.status = 'cancelled';
        }

        if (inv.member_id) {
          const m = db.members.find((x) => x.id === inv.member_id);
          if (m) {
            m.loyalty_points = Math.max(0, m.loyalty_points - inv.points_earned + inv.points_redeemed);
            m.credit_balance = Math.max(0, m.credit_balance - inv.credit_amount);
          }
        }
        saveDb(db);
      },
      getDayClose: async (date = utcDate()) => {
        const db = await getDb();
        await requireAuth(db);
        return getDayCloseInternal(db, date);
      },
    },

    settings: {
      get: async () => {
        const db = await getDb();
        await requireAuth(db);
        return { ...db.settings };
      },
      update: async (partial: Partial<AppSettings>) => {
        const db = await getDb();
        await requireAdmin(db);
        db.settings = { ...db.settings, ...partial };
        saveDb(db);
        return { ...db.settings };
      },
    },

    backup: {
      createNow: async () => {
        const db = await getDb();
        await requireAuth(db);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `otts-gym-backup-${stamp}.json`;
        const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return { path: filename, created_at: new Date().toISOString() };
      },
      chooseDir: async () => null,
    },

    print: {
      cardHtml: async (memberId: number, options) => {
        const db = await getDb();
        await requireAuth(db);
        const m = db.members.find((x) => x.id === memberId);
        if (!m) throw new Error('المشترك غير موجود');
        return buildMemberCardHtml(enrichMember(db, m), db.settings, options);
      },
      receiptHtml: async (invoiceId: number, paperWidthMm: 58 | 80 | 85 = 85) => {
        const db = await getDb();
        await requireAuth(db);
        const inv = db.invoices.find((i) => i.id === invoiceId);
        if (!inv) throw new Error('الفاتورة غير موجودة');
        return buildThermalReceiptHtml(enrichInvoice(db, inv, true), db.settings, { paperWidthMm });
      },
      printHtml: async (html: string) => {
        const db = await getDb();
        await requireAuth(db);
        await new Promise<void>((resolve) => {
          const iframe = document.createElement('iframe');
          iframe.style.position = 'fixed';
          iframe.style.right = '0';
          iframe.style.bottom = '0';
          iframe.style.width = '0';
          iframe.style.height = '0';
          iframe.style.border = '0';
          iframe.srcdoc = html;
          iframe.onload = () => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } finally {
              window.setTimeout(() => {
                iframe.remove();
                resolve();
              }, 500);
            }
          };
          document.body.appendChild(iframe);
        });
      },
    },
  };
}

export function installWebGymApi(): void {
  if (!window.api) {
    window.api = createWebGymApi();
  }
}
