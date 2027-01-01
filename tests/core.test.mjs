import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { openDatabase } = require('../dist-electron/main/db/database.js');
const { GymService } = require('../dist-electron/main/services/gymService.js');

function createTempService() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'otts-gym-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const db = openDatabase(dbPath);
  const service = new GymService(db);
  return {
    db,
    service,
    cleanup: () => {
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

test('default plans include 1200, 1500, 2000 DZD and auth verifies PINs', () => {
  const { service, cleanup } = createTempService();
  try {
    const plans = service.listPlans();
    assert.deepEqual(
      plans.map((p) => p.price),
      [1200, 1500, 2000]
    );
    const users = service.getUsers();
    const admin = users.find((u) => u.role === 'admin');
    const reception = users.find((u) => u.role === 'reception');
    assert.ok(admin && reception);
    assert.equal(service.verifyLogin(admin.id, '1234')?.role, 'admin');
    assert.equal(service.verifyLogin(admin.id, '9999'), null);
    assert.equal(service.verifyLogin(reception.id, '0000')?.role, 'reception');
  } finally {
    cleanup();
  }
});

test('entry-only check-in enforces duplicate guard, daily limit, warning, and void restore', () => {
  const { service, cleanup } = createTempService();
  try {
    const admin = service.getUsers().find((u) => u.role === 'admin');
    const member = service.createMember({ full_name: 'أمين بن علي', phone: '0551234567' });
    assert.ok(member.code.startsWith('OTTS-'));

    // Create a custom 3-session plan with max 1 session/day
    const plan = service.createPlan({
      name: 'اختبار 3 حصص',
      price: 500,
      sessions: 3,
      validity_days: 30,
      max_sessions_per_day: 1,
      expire_unused: 1,
    });
    service.renewSubscription({ member_id: member.id, plan_id: plan.id }, admin);

    // Day 1: Allowed + warning (remaining 2 <= threshold 2)
    const r1 = service.scanCheckIn(member.code, '2026-12-30 10:00:00');
    assert.equal(r1.status, 'warning');
    assert.equal(r1.subscription?.sessions_remaining, 2);

    // Duplicate scan within 2 minutes -> ignored
    const rDup = service.scanCheckIn(member.code, '2026-12-30 10:01:00');
    assert.equal(rDup.status, 'duplicate');

    // Second entry same day after duplicate window -> denied by daily limit (1/day)
    const rDaily = service.scanCheckIn(member.code, '2026-12-30 14:00:00');
    assert.equal(rDaily.status, 'denied_daily_limit');

    // Voiding the visit restores the session!
    service.voidVisit(r1.visit_id, admin, 'خطأ في السكان');
    const afterVoid = service.getActiveSubscriptionSummary(member.id, '2026-12-30');
    assert.equal(afterVoid?.sessions_remaining, 3);

    // Unknown card
    assert.equal(service.scanCheckIn('OTTS-INVALID').status, 'unknown');
  } finally {
    cleanup();
  }
});

test('POS decrements stock, earns & redeems loyalty points, toggles credit, and void reverts everything', () => {
  const { service, cleanup } = createTempService();
  try {
    const admin = service.getUsers().find((u) => u.role === 'admin');
    const member = service.createMember({ full_name: 'ياسين قاسم' });
    const water = service.listProducts().find((p) => p.name.includes('ماء'));
    assert.ok(water);
    const startStock = water.stock_qty;

    // Credit is disabled by default -> must throw
    assert.throws(() =>
      service.createPosSale(
        { member_id: member.id, items: [{ product_id: water.id, qty: 1 }], payment_method: 'credit' },
        admin
      )
    );

    // Cash sale earns loyalty points (100 DZD = 1 point)
    const inv1 = service.createPosSale(
      { member_id: member.id, items: [{ product_id: water.id, qty: 4 }], payment_method: 'cash' },
      admin
    );
    assert.equal(inv1.total, 200);
    assert.equal(inv1.points_earned, 2);
    assert.equal(service.listProducts().find((p) => p.id === water.id).stock_qty, startStock - 4);

    // Enable credit and do a mixed sale redeeming 2 points (10 DZD discount)
    service.updateSettings({ credit_enabled: true });
    const inv2 = service.createPosSale(
      {
        member_id: member.id,
        items: [{ product_id: water.id, qty: 2 }],
        redeem_points: 2,
        payment_method: 'mixed',
        paid_amount: 50,
      },
      admin
    );
    assert.equal(inv2.discount_amount, 10);
    assert.equal(inv2.total, 90);
    assert.equal(inv2.credit_amount, 40);

    // Void inv2 -> restores stock, credit balance, and redeemed points
    service.voidInvoice(inv2.id, admin, 'إرجاع منتج');
    const afterMember = service.getMemberDetail(member.id).member;
    assert.equal(afterMember.credit_balance, 0);
    assert.equal(afterMember.loyalty_points, 2);
    assert.equal(service.listProducts().find((p) => p.id === water.id).stock_qty, startStock - 4);
  } finally {
    cleanup();
  }
});
