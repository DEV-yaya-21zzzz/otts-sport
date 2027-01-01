import type Database from 'better-sqlite3';
import { DEFAULT_SETTINGS } from '../db/database';
import { formatInvoiceNumber, generateMemberCode, hashPin, verifyPin } from './security';
import type {
  ActiveSubscriptionSummary,
  AppSettings,
  CheckInResult,
  CreatePosSaleInput,
  DashboardSummary,
  DayCloseSummary,
  Invoice,
  InvoiceItem,
  Member,
  Plan,
  Product,
  RenewSubscriptionInput,
  User,
  UserRole,
  Visit,
} from '../../shared/types';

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

export class GymService {
  constructor(private readonly db: Database.Database) {}

  // ── Settings & Clock Guard ────────────────────────────────────────────
  getSettings(): AppSettings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const bool = (k: keyof AppSettings) =>
      map.has(k) ? map.get(k) === 'true' || map.get(k) === '1' : Boolean(DEFAULT_SETTINGS[k]);
    const num = (k: keyof AppSettings) =>
      map.has(k) ? Number(map.get(k)) || Number(DEFAULT_SETTINGS[k]) : Number(DEFAULT_SETTINGS[k]);
    const str = (k: keyof AppSettings) =>
      map.has(k) ? String(map.get(k)) : String(DEFAULT_SETTINGS[k]);

    return {
      gym_name: str('gym_name'),
      gym_phone: str('gym_phone'),
      gym_address: str('gym_address'),
      receipt_footer: str('receipt_footer'),
      duplicate_scan_minutes: num('duplicate_scan_minutes'),
      active_window_hours: num('active_window_hours'),
      warning_sessions_threshold: num('warning_sessions_threshold'),
      loyalty_enabled: bool('loyalty_enabled'),
      loyalty_dzd_per_point: num('loyalty_dzd_per_point'),
      loyalty_point_value_dzd: num('loyalty_point_value_dzd'),
      credit_enabled: bool('credit_enabled'),
      backup_dir: str('backup_dir'),
      last_seen_timestamp: str('last_seen_timestamp'),
      printer_name: str('printer_name'),
    };
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const stmt = this.db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    const tx = this.db.transaction(() => {
      for (const [k, v] of Object.entries(partial)) {
        if (v !== undefined) stmt.run(k, String(v));
      }
    });
    tx();
    return this.getSettings();
  }

  checkAndAdvanceClock(): boolean {
    const now = utcNow();
    const row = this.db.prepare("SELECT value FROM settings WHERE key = 'last_seen_timestamp'").get() as
      | { value: string }
      | undefined;
    const prev = row?.value ?? '';
    if (prev && now < prev) {
      return true; // Clock rolled backwards!
    }
    this.db
      .prepare(
        "INSERT INTO settings (key, value) VALUES ('last_seen_timestamp', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run(now);
    return false;
  }

  // ── Auth ──────────────────────────────────────────────────────────────
  getUsers(): User[] {
    return this.db
      .prepare('SELECT id, name, role, active FROM users ORDER BY id ASC')
      .all() as User[];
  }

  verifyLogin(userId: number, pin: string): User | null {
    const row = this.db
      .prepare('SELECT id, name, role, pin_hash, active FROM users WHERE id = ? AND active = 1')
      .get(userId) as (User & { pin_hash: string }) | undefined;
    if (!row) return null;
    if (!verifyPin(pin, row.pin_hash)) return null;
    return { id: row.id, name: row.name, role: row.role, active: row.active };
  }

  createUser(data: { name: string; role: UserRole; pin: string }): User {
    if (!data.name.trim()) throw new Error('الاسم مطلوب');
    if (data.pin.length < 4) throw new Error('الرمز السري يجب أن يكون 4 أرقام على الأقل');
    const res = this.db
      .prepare('INSERT INTO users (name, role, pin_hash, active) VALUES (?, ?, ?, 1)')
      .run(data.name.trim(), data.role, hashPin(data.pin));
    return this.db
      .prepare('SELECT id, name, role, active FROM users WHERE id = ?')
      .get(res.lastInsertRowid) as User;
  }

  updateUser(data: { id: number; name: string; role: UserRole; active: number; pin?: string }): void {
    if (data.pin && data.pin.length > 0) {
      if (data.pin.length < 4) throw new Error('الرمز السري يجب أن يكون 4 أرقام على الأقل');
      this.db
        .prepare('UPDATE users SET name = ?, role = ?, active = ?, pin_hash = ? WHERE id = ?')
        .run(data.name.trim(), data.role, data.active ? 1 : 0, hashPin(data.pin), data.id);
    } else {
      this.db
        .prepare('UPDATE users SET name = ?, role = ?, active = ? WHERE id = ?')
        .run(data.name.trim(), data.role, data.active ? 1 : 0, data.id);
    }
  }

  // ── Internal helper: Active subscription summary ──────────────────────
  getActiveSubscriptionSummary(memberId: number, refDate = utcDate()): ActiveSubscriptionSummary | null {
    const subs = this.db
      .prepare(
        `SELECT s.id, s.plan_id, p.name as plan_name, s.sessions_total,
                s.max_sessions_per_day, s.price_paid, s.starts_on, s.ends_on
         FROM subscriptions s
         JOIN plans p ON p.id = s.plan_id
         WHERE s.member_id = ? AND s.status = 'active' AND s.ends_on >= ?
         ORDER BY s.ends_on ASC, s.id ASC`
      )
      .all(memberId, refDate) as Array<{
      id: number;
      plan_id: number;
      plan_name: string;
      sessions_total: number | null;
      max_sessions_per_day: number | null;
      price_paid: number;
      starts_on: string;
      ends_on: string;
    }>;

    for (const sub of subs) {
      const usedRow = this.db
        .prepare('SELECT COUNT(*) as c FROM visits WHERE subscription_id = ? AND voided = 0')
        .get(sub.id) as { c: number };
      const todayRow = this.db
        .prepare(
          "SELECT COUNT(*) as c FROM visits WHERE subscription_id = ? AND voided = 0 AND substr(checked_in_at, 1, 10) = ?"
        )
        .get(sub.id, refDate) as { c: number };

      const remaining = sub.sessions_total === null ? null : Math.max(0, sub.sessions_total - usedRow.c);
      if (remaining === null || remaining > 0) {
        return {
          ...sub,
          sessions_used: usedRow.c,
          sessions_remaining: remaining,
          sessions_today: todayRow.c,
        };
      }
    }
    return null;
  }

  // ── Check-in (ENTRY-ONLY, single SQLite transaction) ──────────────────
  scanCheckIn(rawCode: string, nowIso?: string): CheckInResult {
    const code = rawCode.trim().toUpperCase();
    const now = nowIso ?? utcNow();
    const today = now.slice(0, 10);
    const settings = this.getSettings();

    const tx = this.db.transaction((): CheckInResult => {
      const member = this.db
        .prepare('SELECT * FROM members WHERE upper(code) = ? AND archived = 0')
        .get(code) as Member | undefined;

      if (!member) {
        return {
          status: 'unknown',
          message: 'بطاقة غير معروفة — لم يتم العثور على مشترك بهذا الرمز',
          timestamp: now,
        };
      }

      // 1. Duplicate scan guard (< duplicate_scan_minutes)
      const lastVisit = this.db
        .prepare(
          'SELECT id, checked_in_at FROM visits WHERE member_id = ? AND voided = 0 ORDER BY checked_in_at DESC LIMIT 1'
        )
        .get(member.id) as { id: number; checked_in_at: string } | undefined;

      if (lastVisit) {
        const lastMs = Date.parse(`${lastVisit.checked_in_at.replace(' ', 'T')}Z`);
        const nowMs = Date.parse(`${now.replace(' ', 'T')}Z`);
        const diffMin = (nowMs - lastMs) / 60000;
        if (diffMin >= 0 && diffMin < settings.duplicate_scan_minutes) {
          const activeSub = this.getActiveSubscriptionSummary(member.id, today);
          return {
            status: 'duplicate',
            message: `تم تسجيل دخول ${member.full_name} قبل لحظات — سكان مكرر`,
            member: { ...member, active_sub: activeSub },
            subscription: activeSub,
            timestamp: now,
          };
        }
      }

      // 2. Find active valid subscription with remaining sessions
      const sub = this.getActiveSubscriptionSummary(member.id, today);
      if (!sub) {
        return {
          status: 'denied_expired',
          message: 'لقد نفد اشتراكك — جدّد للاستفادة من خدمات القاعة',
          member: { ...member, active_sub: null },
          subscription: null,
          timestamp: now,
        };
      }

      // 3. Enforce per-plan daily session limit (e.g., 1 or 2 sessions per day)
      if (sub.max_sessions_per_day !== null && sub.sessions_today >= sub.max_sessions_per_day) {
        return {
          status: 'denied_daily_limit',
          message: `تجاوزت الحد اليومي لهذا الاشتراك (${sub.max_sessions_per_day} حصة في اليوم)`,
          member: { ...member, active_sub: sub },
          subscription: sub,
          timestamp: now,
        };
      }

      // 4. Record entry visit
      const res = this.db
        .prepare('INSERT INTO visits (member_id, subscription_id, checked_in_at, voided) VALUES (?, ?, ?, 0)')
        .run(member.id, sub.id, now);

      const updatedSub: ActiveSubscriptionSummary = {
        ...sub,
        sessions_used: sub.sessions_used + 1,
        sessions_today: sub.sessions_today + 1,
        sessions_remaining: sub.sessions_remaining === null ? null : sub.sessions_remaining - 1,
      };

      const isWarning =
        updatedSub.sessions_remaining !== null &&
        updatedSub.sessions_remaining <= settings.warning_sessions_threshold;

      return {
        status: isWarning ? 'warning' : 'allowed',
        message: isWarning
          ? updatedSub.sessions_remaining === 0
            ? 'دخول مقبول — هذه آخر حصة في اشتراكك، يُنصح بالتجديد'
            : `دخول مقبول — تنبيه: بقيت ${updatedSub.sessions_remaining} حصص فقط`
          : 'دخول مقبول — حصة تدريبية موفقة',
        member: { ...member, active_sub: updatedSub },
        subscription: updatedSub,
        visit_id: Number(res.lastInsertRowid),
        timestamp: now,
      };
    });

    return tx();
  }

  voidVisit(visitId: number, adminUser: User, reason: string): void {
    if (adminUser.role !== 'admin') throw new Error('إلغاء الحصة متاح للمدير فقط');
    this.db
      .prepare('UPDATE visits SET voided = 1, voided_by = ?, void_reason = ? WHERE id = ?')
      .run(adminUser.id, reason.trim() || 'إلغاء يدوي', visitId);
  }

  listRecentVisits(limit = 25): Visit[] {
    return this.db
      .prepare(
        `SELECT v.id, v.member_id, m.full_name as member_name, m.code as member_code,
                v.subscription_id, p.name as plan_name, v.checked_in_at, v.voided, v.voided_by, v.void_reason
         FROM visits v
         JOIN members m ON m.id = v.member_id
         JOIN subscriptions s ON s.id = v.subscription_id
         JOIN plans p ON p.id = s.plan_id
         ORDER BY v.checked_in_at DESC, v.id DESC
         LIMIT ?`
      )
      .all(limit) as Visit[];
  }

  // ── Members ───────────────────────────────────────────────────────────
  listMembers(filter?: { search?: string; status?: 'all' | 'active' | 'expired' }): Member[] {
    const q = filter?.search?.trim() ?? '';
    const rows = (q
      ? this.db
          .prepare(
            `SELECT * FROM members
             WHERE archived = 0 AND (full_name LIKE ? OR code LIKE ? OR IFNULL(phone,'') LIKE ?)
             ORDER BY id DESC`
          )
          .all(`%${q}%`, `%${q}%`, `%${q}%`)
      : this.db.prepare('SELECT * FROM members WHERE archived = 0 ORDER BY id DESC').all()) as Member[];

    const enriched = rows.map((m) => ({
      ...m,
      active_sub: this.getActiveSubscriptionSummary(m.id),
    }));

    if (filter?.status === 'active') return enriched.filter((m) => Boolean(m.active_sub));
    if (filter?.status === 'expired') return enriched.filter((m) => !m.active_sub);
    return enriched;
  }

  getMemberDetail(id: number) {
    const member = this.db.prepare('SELECT * FROM members WHERE id = ?').get(id) as Member | undefined;
    if (!member) return null;
    member.active_sub = this.getActiveSubscriptionSummary(id);

    const visits = this.db
      .prepare(
        `SELECT v.*, p.name as plan_name
         FROM visits v
         JOIN subscriptions s ON s.id = v.subscription_id
         JOIN plans p ON p.id = s.plan_id
         WHERE v.member_id = ?
         ORDER BY v.checked_in_at DESC LIMIT 50`
      )
      .all(id) as Visit[];

    const subRows = this.db
      .prepare(
        `SELECT s.id, s.plan_id, p.name as plan_name, s.sessions_total, s.max_sessions_per_day,
                s.price_paid, s.starts_on, s.ends_on
         FROM subscriptions s
         JOIN plans p ON p.id = s.plan_id
         WHERE s.member_id = ?
         ORDER BY s.id DESC`
      )
      .all(id) as Array<Omit<ActiveSubscriptionSummary, 'sessions_used' | 'sessions_remaining' | 'sessions_today'>>;

    const today = utcDate();
    const subscriptions: ActiveSubscriptionSummary[] = subRows.map((sub) => {
      const used = (
        this.db.prepare('SELECT COUNT(*) as c FROM visits WHERE subscription_id = ? AND voided = 0').get(sub.id) as { c: number }
      ).c;
      const td = (
        this.db
          .prepare('SELECT COUNT(*) as c FROM visits WHERE subscription_id = ? AND voided = 0 AND substr(checked_in_at,1,10) = ?')
          .get(sub.id, today) as { c: number }
      ).c;
      return {
        ...sub,
        sessions_used: used,
        sessions_remaining: sub.sessions_total === null ? null : Math.max(0, sub.sessions_total - used),
        sessions_today: td,
      };
    });

    const invoices = this.db
      .prepare(
        `SELECT i.*, u.name as user_name
         FROM invoices i JOIN users u ON u.id = i.user_id
         WHERE i.member_id = ?
         ORDER BY i.id DESC LIMIT 30`
      )
      .all(id) as Invoice[];

    return { member, visits, subscriptions, invoices };
  }

  createMember(data: { full_name: string; phone?: string; photo_path?: string | null }): Member {
    if (!data.full_name.trim()) throw new Error('اسم المشترك مطلوب');
    let code = generateMemberCode();
    while (this.db.prepare('SELECT 1 FROM members WHERE code = ?').get(code)) {
      code = generateMemberCode();
    }
    const res = this.db
      .prepare('INSERT INTO members (code, full_name, phone, photo_path) VALUES (?, ?, ?, ?)')
      .run(code, data.full_name.trim(), data.phone?.trim() || null, data.photo_path || null);
    return {
      ...(this.db.prepare('SELECT * FROM members WHERE id = ?').get(res.lastInsertRowid) as Member),
      active_sub: null,
    };
  }

  updateMember(data: { id: number; full_name: string; phone?: string; photo_path?: string | null; archived?: number }): Member {
    this.db
      .prepare('UPDATE members SET full_name = ?, phone = ?, photo_path = ?, archived = ? WHERE id = ?')
      .run(
        data.full_name.trim(),
        data.phone?.trim() || null,
        data.photo_path ?? null,
        data.archived ? 1 : 0,
        data.id
      );
    const m = this.db.prepare('SELECT * FROM members WHERE id = ?').get(data.id) as Member;
    return { ...m, active_sub: this.getActiveSubscriptionSummary(m.id) };
  }

  regenerateMemberCode(id: number): string {
    let code = generateMemberCode();
    while (this.db.prepare('SELECT 1 FROM members WHERE code = ?').get(code)) {
      code = generateMemberCode();
    }
    this.db.prepare('UPDATE members SET code = ? WHERE id = ?').run(code, id);
    return code;
  }

  settleMemberCredit(memberId: number, amount: number, user: User): Member {
    if (amount <= 0) throw new Error('المبلغ يجب أن يكون أكبر من 0');
    const tx = this.db.transaction(() => {
      const m = this.db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as Member | undefined;
      if (!m) throw new Error('المشترك غير موجود');
      const paid = Math.min(Math.round(amount), m.credit_balance);
      if (paid <= 0) throw new Error('لا يوجد دين مسجل على هذا المشترك');

      this.db.prepare('UPDATE members SET credit_balance = credit_balance - ? WHERE id = ?').run(paid, memberId);
      const invNum = this.nextInvoiceNumber();
      const inv = this.db
        .prepare(
          `INSERT INTO invoices (number, member_id, user_id, subtotal, discount_amount, total, paid_amount, credit_amount, payment_method, status)
           VALUES (?, ?, ?, ?, 0, ?, ?, 0, 'cash', 'paid')`
        )
        .run(invNum, memberId, user.id, paid, paid, paid);
      this.db
        .prepare('INSERT INTO invoice_items (invoice_id, product_id, label, qty, unit_price) VALUES (?, NULL, ?, 1, ?)')
        .run(inv.lastInsertRowid, 'تسديد دين (كريدي)', paid);
    });
    tx();
    const updated = this.db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as Member;
    return { ...updated, active_sub: this.getActiveSubscriptionSummary(memberId) };
  }

  // ── Plans ─────────────────────────────────────────────────────────────
  listPlans(includeInactive = false): Plan[] {
    return (
      includeInactive
        ? this.db.prepare('SELECT * FROM plans ORDER BY price ASC, id ASC').all()
        : this.db.prepare('SELECT * FROM plans WHERE active = 1 ORDER BY price ASC, id ASC').all()
    ) as Plan[];
  }

  createPlan(data: Omit<Plan, 'id' | 'active'>): Plan {
    if (!data.name.trim()) throw new Error('اسم الفئة مطلوب');
    const res = this.db
      .prepare(
        `INSERT INTO plans (name, price, sessions, validity_days, max_sessions_per_day, expire_unused, active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        data.name.trim(),
        Math.max(0, Math.round(data.price)),
        data.sessions && data.sessions > 0 ? Math.round(data.sessions) : null,
        Math.max(1, Math.round(data.validity_days)),
        data.max_sessions_per_day && data.max_sessions_per_day > 0 ? Math.round(data.max_sessions_per_day) : null,
        data.expire_unused ? 1 : 0
      );
    return this.db.prepare('SELECT * FROM plans WHERE id = ?').get(res.lastInsertRowid) as Plan;
  }

  updatePlan(data: Plan): Plan {
    this.db
      .prepare(
        `UPDATE plans SET name = ?, price = ?, sessions = ?, validity_days = ?, max_sessions_per_day = ?, expire_unused = ?, active = ?
         WHERE id = ?`
      )
      .run(
        data.name.trim(),
        Math.max(0, Math.round(data.price)),
        data.sessions && data.sessions > 0 ? Math.round(data.sessions) : null,
        Math.max(1, Math.round(data.validity_days)),
        data.max_sessions_per_day && data.max_sessions_per_day > 0 ? Math.round(data.max_sessions_per_day) : null,
        data.expire_unused ? 1 : 0,
        data.active ? 1 : 0,
        data.id
      );
    return this.db.prepare('SELECT * FROM plans WHERE id = ?').get(data.id) as Plan;
  }

  // ── Invoice numbering helper ──────────────────────────────────────────
  private nextInvoiceNumber(): string {
    const today = utcDate();
    const row = this.db
      .prepare("SELECT COUNT(*) as c FROM invoices WHERE substr(created_at, 1, 10) = ?")
      .get(today) as { c: number };
    return formatInvoiceNumber(today, row.c + 1);
  }

  // ── Subscriptions (Renew) ─────────────────────────────────────────────
  renewSubscription(input: RenewSubscriptionInput, user: User): Invoice {
    const settings = this.getSettings();
    const tx = this.db.transaction(() => {
      const member = this.db.prepare('SELECT * FROM members WHERE id = ?').get(input.member_id) as Member | undefined;
      if (!member) throw new Error('المشترك غير موجود');
      const plan = this.db.prepare('SELECT * FROM plans WHERE id = ? AND active = 1').get(input.plan_id) as Plan | undefined;
      if (!plan) throw new Error('فئة الاشتراك غير موجودة');

      const subtotal = plan.price;
      const discount = Math.min(subtotal, Math.max(0, Math.round(input.discount_amount ?? 0)));
      const total = subtotal - discount;
      const method = input.payment_method ?? 'cash';

      if ((method === 'credit' || method === 'mixed') && !settings.credit_enabled) {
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

      const invNum = this.nextInvoiceNumber();
      const invRes = this.db
        .prepare(
          `INSERT INTO invoices (number, member_id, user_id, subtotal, discount_amount, points_redeemed, points_earned, total, paid_amount, credit_amount, payment_method, status)
           VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, 'paid')`
        )
        .run(invNum, member.id, user.id, subtotal, discount, total, paid, credit, method);
      const invoiceId = Number(invRes.lastInsertRowid);

      this.db
        .prepare('INSERT INTO invoice_items (invoice_id, product_id, label, qty, unit_price) VALUES (?, NULL, ?, 1, ?)')
        .run(invoiceId, `اشتراك: ${plan.name}`, plan.price);

      const startsOn = utcDate();
      const endsOn = addDays(startsOn, plan.validity_days);

      this.db
        .prepare(
          `INSERT INTO subscriptions (member_id, plan_id, invoice_id, sessions_total, max_sessions_per_day, price_paid, starts_on, ends_on, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
        )
        .run(member.id, plan.id, invoiceId, plan.sessions, plan.max_sessions_per_day, total, startsOn, endsOn);

      if (credit > 0) {
        this.db.prepare('UPDATE members SET credit_balance = credit_balance + ? WHERE id = ?').run(credit, member.id);
      }

      return invoiceId;
    });

    const invoiceId = tx();
    return this.getInvoice(invoiceId)!;
  }

<<<<<<< HEAD
=======
  extendSubscriptionEndDate(subscriptionId: number, newEndsOn: string): void {
    const res = this.db
      .prepare('UPDATE subscriptions SET ends_on = ? WHERE id = ?')
      .run(newEndsOn.slice(0, 10), subscriptionId);
    if (res.changes === 0) throw new Error('الاشتراك غير موجود');
  }

  transferSubscription(subscriptionId: number, toMemberId: number): void {
    const target = this.db
      .prepare('SELECT id FROM members WHERE id = ? AND archived = 0')
      .get(toMemberId) as { id: number } | undefined;
    if (!target) throw new Error('المشترك الهدف غير موجود');
    const res = this.db
      .prepare('UPDATE subscriptions SET member_id = ? WHERE id = ?')
      .run(toMemberId, subscriptionId);
    if (res.changes === 0) throw new Error('الاشتراك غير موجود');
  }

>>>>>>> 5f0c3ac (Initial commit)
  // ── Products & Stock ──────────────────────────────────────────────────
  listProducts(includeInactive = false): Product[] {
    const sql = `
      SELECT p.*, COALESCE(SUM(sm.qty), 0) as stock_qty
      FROM products p
      LEFT JOIN stock_moves sm ON sm.product_id = p.id
      ${includeInactive ? '' : 'WHERE p.active = 1'}
      GROUP BY p.id
      ORDER BY p.name ASC
    `;
    return this.db.prepare(sql).all() as Product[];
  }

  getProductByBarcode(barcode: string): Product | null {
    const row = this.db
      .prepare(
        `SELECT p.*, COALESCE(SUM(sm.qty), 0) as stock_qty
         FROM products p
         LEFT JOIN stock_moves sm ON sm.product_id = p.id
         WHERE p.barcode = ? AND p.active = 1
         GROUP BY p.id`
      )
      .get(barcode.trim()) as Product | undefined;
    return row ?? null;
  }

  createProduct(data: Omit<Product, 'id' | 'active' | 'stock_qty'> & { initial_stock?: number }): Product {
    if (!data.name.trim()) throw new Error('اسم المنتج مطلوب');
    const tx = this.db.transaction(() => {
      const res = this.db
        .prepare(
          `INSERT INTO products (name, category, barcode, sale_price, cost_price, min_stock, active)
           VALUES (?, ?, ?, ?, ?, ?, 1)`
        )
        .run(
          data.name.trim(),
          data.category?.trim() || null,
          data.barcode?.trim() || null,
          Math.max(0, Math.round(data.sale_price)),
          Math.max(0, Math.round(data.cost_price)),
          Math.max(0, Math.round(data.min_stock))
        );
      const id = Number(res.lastInsertRowid);
      if (data.initial_stock && data.initial_stock > 0) {
        this.db
          .prepare("INSERT INTO stock_moves (product_id, qty, reason) VALUES (?, ?, 'purchase')")
          .run(id, Math.round(data.initial_stock));
      }
      return id;
    });
    const id = tx();
    return this.listProducts(true).find((p) => p.id === id)!;
  }

  updateProduct(data: Omit<Product, 'stock_qty'>): Product {
    this.db
      .prepare(
        `UPDATE products SET name = ?, category = ?, barcode = ?, sale_price = ?, cost_price = ?, min_stock = ?, active = ?
         WHERE id = ?`
      )
      .run(
        data.name.trim(),
        data.category?.trim() || null,
        data.barcode?.trim() || null,
        Math.max(0, Math.round(data.sale_price)),
        Math.max(0, Math.round(data.cost_price)),
        Math.max(0, Math.round(data.min_stock)),
        data.active ? 1 : 0,
        data.id
      );
    return this.listProducts(true).find((p) => p.id === data.id)!;
  }

  addStockMove(data: { product_id: number; qty: number; reason: 'purchase' | 'adjust' }): void {
    if (data.qty === 0) throw new Error('الكمية يجب أن لا تساوي 0');
    this.db
      .prepare('INSERT INTO stock_moves (product_id, qty, reason) VALUES (?, ?, ?)')
      .run(data.product_id, Math.round(data.qty), data.reason);
  }

  // ── POS Sale (Loyalty points + Discounts + Optional Credit) ───────────
  createPosSale(input: CreatePosSaleInput, user: User): Invoice {
    if (!input.items.length) throw new Error('السلة فارغة');
    const settings = this.getSettings();

    const tx = this.db.transaction(() => {
      if ((input.payment_method === 'credit' || input.payment_method === 'mixed') && !settings.credit_enabled) {
        throw new Error('ميزة البيع بالكريدي غير مفعّلة في الإعدادات');
      }
      if ((input.payment_method === 'credit' || input.payment_method === 'mixed') && !input.member_id) {
        throw new Error('يجب اختيار مشترك لتسجيل بيع بالكريدي');
      }

      let member: Member | undefined;
      if (input.member_id) {
        member = this.db.prepare('SELECT * FROM members WHERE id = ?').get(input.member_id) as Member | undefined;
        if (!member) throw new Error('المشترك غير موجود');
      }

      let subtotal = 0;
      const lines: Array<{ product_id: number; label: string; qty: number; unit_price: number }> = [];
      for (const item of input.items) {
        if (item.qty <= 0) throw new Error('كمية غير صالحة');
        const p = this.db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(item.product_id) as
          | Product
          | undefined;
        if (!p) throw new Error('أحد المنتجات غير موجود');
        subtotal += p.sale_price * item.qty;
        lines.push({ product_id: p.id, label: p.name, qty: item.qty, unit_price: p.sale_price });
      }

      const manualDiscount = Math.max(0, Math.round(input.discount_amount ?? 0));
      let pointsRedeemed = 0;
      let pointsDiscount = 0;

      if (member && settings.loyalty_enabled && input.redeem_points && input.redeem_points > 0) {
        pointsRedeemed = Math.min(member.loyalty_points, Math.floor(input.redeem_points));
        pointsDiscount = pointsRedeemed * settings.loyalty_point_value_dzd;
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
      if (member && settings.loyalty_enabled && settings.loyalty_dzd_per_point > 0) {
        pointsEarned = Math.floor(paid / settings.loyalty_dzd_per_point);
      }

      const invNum = this.nextInvoiceNumber();
      const invRes = this.db
        .prepare(
          `INSERT INTO invoices (number, member_id, user_id, subtotal, discount_amount, points_redeemed, points_earned, total, paid_amount, credit_amount, payment_method, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid')`
        )
        .run(
          invNum,
          member?.id ?? null,
          user.id,
          subtotal,
          totalDiscount,
          pointsRedeemed,
          pointsEarned,
          total,
          paid,
          credit,
          input.payment_method
        );
      const invoiceId = Number(invRes.lastInsertRowid);

      const insertItem = this.db.prepare(
        'INSERT INTO invoice_items (invoice_id, product_id, label, qty, unit_price) VALUES (?, ?, ?, ?, ?)'
      );
      const insertStock = this.db.prepare(
        "INSERT INTO stock_moves (product_id, qty, reason, invoice_id) VALUES (?, ?, 'sale', ?)"
      );
      for (const l of lines) {
        insertItem.run(invoiceId, l.product_id, l.label, l.qty, l.unit_price);
        insertStock.run(l.product_id, -l.qty, invoiceId);
      }

      if (member) {
        const netPoints = member.loyalty_points - pointsRedeemed + pointsEarned;
        this.db
          .prepare('UPDATE members SET loyalty_points = ?, credit_balance = credit_balance + ? WHERE id = ?')
          .run(Math.max(0, netPoints), credit, member.id);
      }

      return invoiceId;
    });

    const invoiceId = tx();
    return this.getInvoice(invoiceId)!;
  }

  // ── Invoices & Void ───────────────────────────────────────────────────
  listInvoices(date = utcDate()): Invoice[] {
    return this.db
      .prepare(
        `SELECT i.*, m.full_name as member_name, u.name as user_name, vu.name as voided_by_name
         FROM invoices i
         LEFT JOIN members m ON m.id = i.member_id
         JOIN users u ON u.id = i.user_id
         LEFT JOIN users vu ON vu.id = i.voided_by
         WHERE substr(i.created_at, 1, 10) = ?
         ORDER BY i.id DESC`
      )
      .all(date) as Invoice[];
  }

  getInvoice(id: number): Invoice | null {
    const inv = this.db
      .prepare(
        `SELECT i.*, m.full_name as member_name, u.name as user_name, vu.name as voided_by_name
         FROM invoices i
         LEFT JOIN members m ON m.id = i.member_id
         JOIN users u ON u.id = i.user_id
         LEFT JOIN users vu ON vu.id = i.voided_by
         WHERE i.id = ?`
      )
      .get(id) as Invoice | undefined;
    if (!inv) return null;
    inv.items = this.db
      .prepare('SELECT id, product_id, label, qty, unit_price FROM invoice_items WHERE invoice_id = ?')
      .all(id) as InvoiceItem[];
    return inv;
  }

  voidInvoice(id: number, adminUser: User, reason: string): void {
    if (adminUser.role !== 'admin') throw new Error('إلغاء الفواتير متاح للمدير فقط');
    const tx = this.db.transaction(() => {
      const inv = this.db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as Invoice | undefined;
      if (!inv) throw new Error('الفاتورة غير موجودة');
      if (inv.status === 'void') throw new Error('الفاتورة ملغاة مسبقاً');

      this.db
        .prepare(
          "UPDATE invoices SET status = 'void', voided_by = ?, void_reason = ?, voided_at = datetime('now') WHERE id = ?"
        )
        .run(adminUser.id, reason.trim() || 'إلغاء بواسطة المدير', id);

      // Reverse stock moves for product lines
      const items = this.db
        .prepare('SELECT product_id, qty FROM invoice_items WHERE invoice_id = ? AND product_id IS NOT NULL')
        .all(id) as Array<{ product_id: number; qty: number }>;
      for (const item of items) {
        this.db
          .prepare("INSERT INTO stock_moves (product_id, qty, reason, invoice_id) VALUES (?, ?, 'void', ?)")
          .run(item.product_id, item.qty, id);
      }

      // Cancel subscriptions linked to this invoice
      this.db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE invoice_id = ?").run(id);

      // Reverse loyalty points & credit balance if tied to a member
      if (inv.member_id) {
        const m = this.db.prepare('SELECT loyalty_points, credit_balance FROM members WHERE id = ?').get(inv.member_id) as {
          loyalty_points: number;
          credit_balance: number;
        };
        const revertedPoints = Math.max(0, m.loyalty_points - inv.points_earned + inv.points_redeemed);
        const revertedCredit = Math.max(0, m.credit_balance - inv.credit_amount);
        this.db
          .prepare('UPDATE members SET loyalty_points = ?, credit_balance = ? WHERE id = ?')
          .run(revertedPoints, revertedCredit, inv.member_id);
      }
    });
    tx();
  }

  getDayClose(date = utcDate()): DayCloseSummary {
    const row = this.db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as invoice_count,
           SUM(CASE WHEN status = 'void' THEN 1 ELSE 0 END) as void_count,
           COALESCE(SUM(CASE WHEN status = 'paid' THEN paid_amount ELSE 0 END), 0) as cash_total,
           COALESCE(SUM(CASE WHEN status = 'paid' THEN credit_amount ELSE 0 END), 0) as credit_total,
           COALESCE(SUM(CASE WHEN status = 'paid' THEN discount_amount ELSE 0 END), 0) as discounts_total,
           COALESCE(SUM(CASE WHEN status = 'paid' THEN total ELSE 0 END), 0) as gross_total
         FROM invoices
         WHERE substr(created_at, 1, 10) = ?`
      )
      .get(date) as {
      invoice_count: number | null;
      void_count: number | null;
      cash_total: number;
      credit_total: number;
      discounts_total: number;
      gross_total: number;
    };

    const posRev = (
      this.db
        .prepare(
          `SELECT COALESCE(SUM(ii.qty * ii.unit_price), 0) as rev
           FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
           WHERE i.status = 'paid' AND ii.product_id IS NOT NULL AND substr(i.created_at, 1, 10) = ?`
        )
        .get(date) as { rev: number }
    ).rev;

    const subRev = (
      this.db
        .prepare(
          `SELECT COALESCE(SUM(ii.qty * ii.unit_price), 0) as rev
           FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
           WHERE i.status = 'paid' AND ii.product_id IS NULL AND substr(i.created_at, 1, 10) = ?`
        )
        .get(date) as { rev: number }
    ).rev;

    return {
      date,
      invoice_count: row.invoice_count ?? 0,
      void_count: row.void_count ?? 0,
      cash_total: row.cash_total,
      credit_total: row.credit_total,
      discounts_total: row.discounts_total,
      gross_total: row.gross_total,
      subscriptions_revenue: subRev,
      pos_revenue: posRev,
    };
  }

  // ── Dashboard ─────────────────────────────────────────────────────────
  getDashboardSummary(): DashboardSummary {
    const clockWarning = this.checkAndAdvanceClock();
    const today = utcDate();
    const settings = this.getSettings();

    const todayCheckins = (
      this.db
        .prepare('SELECT COUNT(*) as c FROM visits WHERE voided = 0 AND substr(checked_in_at, 1, 10) = ?')
        .get(today) as { c: number }
    ).c;

    const windowStart = new Date(Date.now() - settings.active_window_hours * 3600 * 1000)
      .toISOString()
      .replace('T', ' ')
      .slice(0, 19);
    const estimatedInside = (
      this.db
        .prepare('SELECT COUNT(DISTINCT member_id) as c FROM visits WHERE voided = 0 AND checked_in_at >= ?')
        .get(windowStart) as { c: number }
    ).c;

    const dayClose = this.getDayClose(today);
    const members = this.listMembers({ status: 'active' });
    const expiringSoon: DashboardSummary['expiring_soon'] = [];
    const soonDate = addDays(today, 5);

    for (const m of members) {
      const s = m.active_sub;
      if (!s) continue;
      if (s.sessions_remaining !== null && s.sessions_remaining <= settings.warning_sessions_threshold) {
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

    const lowStockCount = this.listProducts().filter((p) => p.stock_qty <= p.min_stock).length;

    return {
      today_checkins: todayCheckins,
      estimated_inside: estimatedInside,
      today_revenue: dayClose.cash_total,
      today_credit: dayClose.credit_total,
      active_members: members.length,
      expiring_soon: expiringSoon.slice(0, 10),
      low_stock_count: lowStockCount,
      recent_visits: this.listRecentVisits(12),
      clock_warning: clockWarning,
    };
  }
}
