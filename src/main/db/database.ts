import Database from 'better-sqlite3';
import { SCHEMA_SQL } from './schema';
import { hashPin } from '../services/security';
import type { AppSettings } from '../../shared/types';

export const DEFAULT_SETTINGS: AppSettings = {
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
  backup_dir: '',
  last_seen_timestamp: '',
  printer_name: '',
};

export function openDatabase(dbPath: string): Database.Database {
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.exec(SCHEMA_SQL);
  seedDefaults(db);
  return db;
}

function seedDefaults(db: Database.Database): void {
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (name, role, pin_hash, active) VALUES (?, ?, ?, 1)'
    );
    // Default initial PINs (change immediately in Settings on first deployment)
    insertUser.run('المدير', 'admin', hashPin('1234'));
    insertUser.run('الاستقبال', 'reception', hashPin('0000'));
  }

  const upsertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  const insertSettings = db.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      upsertSetting.run(key, String(value));
    }
  });
  insertSettings();

  const planCount = (db.prepare('SELECT COUNT(*) as c FROM plans').get() as { c: number }).c;
  if (planCount === 0) {
    const insertPlan = db.prepare(
      `INSERT INTO plans (name, price, sessions, validity_days, max_sessions_per_day, expire_unused, active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    // Exact prices requested in whole DZD (1200 / 1500 / 2000)
    insertPlan.run('اشتراك اقتصادي — 12 حصة', 1200, 12, 30, 1, 1);
    insertPlan.run('اشتراك قياسي — 16 حصة', 1500, 16, 30, 1, 1);
    insertPlan.run('اشتراك مفتوح شهري (VIP)', 2000, null, 30, 2, 1);
  }

  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  if (productCount === 0) {
    const insertProduct = db.prepare(
      `INSERT INTO products (name, category, barcode, sale_price, cost_price, min_stock, active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    const insertStock = db.prepare(
      `INSERT INTO stock_moves (product_id, qty, reason) VALUES (?, ?, 'purchase')`
    );
    const seedProducts = [
      { name: 'ماء معدني 0.5 لتر', category: 'مشروبات', barcode: '613000100001', sale: 50, cost: 25, min: 20, qty: 48 },
      { name: 'مشروب طاقة 250 مل', category: 'مشروبات', barcode: '613000100002', sale: 200, cost: 130, min: 12, qty: 24 },
      { name: 'سكوب واي بروتين', category: 'مكملات', barcode: '613000100003', sale: 350, cost: 220, min: 10, qty: 20 },
      { name: 'بار بروتين شوكولاتة', category: 'سناك', barcode: '613000100004', sale: 300, cost: 190, min: 8, qty: 15 },
    ];
    const tx = db.transaction(() => {
      for (const p of seedProducts) {
        const res = insertProduct.run(p.name, p.category, p.barcode, p.sale, p.cost, p.min);
        insertStock.run(res.lastInsertRowid, p.qty);
      }
    });
    tx();
  }
}
