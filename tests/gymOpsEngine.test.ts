import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  classifyBmi,
  computeBmi,
  computeCoachCommissionSummary,
  computeFreezeExtensionDays,
  computeMetricDeltas,
  computePeakHours,
  computeShiftTotals,
  computeShiftVariance,
  diffDaysInclusive,
  findActiveFreezeForMember,
  findInactiveMembers,
  validateBackupPayload,
  validateFreezeInput,
} from '../src/renderer/utils/gymOpsEngine';
import type { BodyMetric, ClassSession, Coach, Invoice, Member, SubscriptionFreeze, Visit } from '../src/shared/types';

test('freeze engine validates ranges, detects active freezes, and computes extension days', () => {
  assert.equal(diffDaysInclusive('2027-01-01', '2027-01-05'), 5);
  assert.equal(addDaysIso('2027-01-31', 5), '2027-02-05');

  assert.equal(validateFreezeInput('2027-01-10', '2027-01-05').ok, false);
  assert.equal(validateFreezeInput('2027-01-01', '2027-01-10').days, 10);

  const freeze: SubscriptionFreeze = {
    id: 'f1',
    subscription_id: 1,
    member_id: 10,
    member_name: 'أحمد',
    plan_name: 'شهري',
    start_date: '2027-01-01',
    end_date: '2027-01-10',
    reason: 'سفر',
    status: 'active',
    days_extended: 0,
    created_by: 'المدير',
    created_at: '2027-01-01 09:00:00',
  };

  assert.ok(findActiveFreezeForMember([freeze], 10, '2027-01-05'));
  assert.equal(findActiveFreezeForMember([freeze], 10, '2027-01-11'), null);
  assert.equal(computeFreezeExtensionDays(freeze, '2027-01-04'), 4);
  assert.equal(computeFreezeExtensionDays(freeze, '2027-01-15'), 10);
});

test('body metrics engine computes BMI, classification, and deltas accurately', () => {
  assert.equal(computeBmi(80, 180), 24.7);
  assert.equal(classifyBmi(24.7).key, 'normal');
  assert.equal(classifyBmi(27.5).key, 'overweight');
  assert.equal(computeBmi(0, 180), null);

  const prev: BodyMetric = {
    id: 'm1',
    member_id: 1,
    recorded_on: '2026-12-01',
    weight_kg: 84,
    height_cm: 180,
    body_fat_pct: 22,
    muscle_mass_kg: 35,
    waist_cm: 92,
  };
  const latest: BodyMetric = {
    id: 'm2',
    member_id: 1,
    recorded_on: '2027-01-01',
    weight_kg: 81.5,
    height_cm: 180,
    body_fat_pct: 19.2,
    muscle_mass_kg: 36.1,
    waist_cm: 88,
  };
  const deltas = computeMetricDeltas(latest, prev);
  assert.equal(deltas.weightDelta, -2.5);
  assert.equal(deltas.bodyFatDelta, -2.8);
  assert.equal(deltas.muscleDelta, 1.1);
  assert.equal(deltas.waistDelta, -4);
});

test('attendance analytics finds inactive members and peak hours', () => {
  const members: Member[] = [
    {
      id: 1,
      code: 'OTTS-1',
      full_name: 'منقطع',
      phone: null,
      photo_path: null,
      loyalty_points: 0,
      credit_balance: 0,
      created_at: '2026-12-01 10:00:00',
      archived: 0,
      active_sub: {
        id: 1,
        plan_id: 1,
        plan_name: 'شهري',
        sessions_total: 12,
        sessions_used: 1,
        sessions_remaining: 11,
        max_sessions_per_day: 1,
        sessions_today: 0,
        starts_on: '2026-12-01',
        ends_on: '2027-01-15',
        price_paid: 1500,
      },
    },
    {
      id: 2,
      code: 'OTTS-2',
      full_name: 'ملتزم',
      phone: null,
      photo_path: null,
      loyalty_points: 0,
      credit_balance: 0,
      created_at: '2026-12-01 10:00:00',
      archived: 0,
      active_sub: {
        id: 2,
        plan_id: 1,
        plan_name: 'شهري',
        sessions_total: 12,
        sessions_used: 5,
        sessions_remaining: 7,
        max_sessions_per_day: 1,
        sessions_today: 0,
        starts_on: '2026-12-01',
        ends_on: '2027-01-15',
        price_paid: 1500,
      },
    },
  ];
  const visits: Visit[] = [
    { id: 1, member_id: 1, subscription_id: 1, checked_in_at: '2026-12-20 18:10:00', voided: 0 },
    { id: 2, member_id: 2, subscription_id: 2, checked_in_at: '2026-12-30 18:40:00', voided: 0 },
    { id: 3, member_id: 2, subscription_id: 2, checked_in_at: '2026-12-31 19:00:00', voided: 1 },
  ];

  const inactive = findInactiveMembers(members, visits, 7, '2027-01-01');
  assert.equal(inactive.length, 1);
  assert.equal(inactive[0].member.id, 1);
  assert.equal(inactive[0].daysAbsent, 12);

  const peaks = computePeakHours(visits);
  const slot18 = peaks.find((p) => p.hourLabel === '18:00');
  assert.equal(slot18?.count, 2);
});

test('coach commission engine supports percent and fixed modes minus payouts', () => {
  const coachPct: Coach = {
    id: 1,
    full_name: 'كريم',
    phone: '0550',
    specialty: 'كروس فيت',
    commission_mode: 'percent_session',
    commission_value: 30,
    active: true,
  };
  const classes: ClassSession[] = [
    {
      id: 'c1',
      title: 'HIIT',
      category: 'crossfit',
      coach_id: 1,
      date: '2027-01-01',
      start_time: '18:00',
      end_time: '19:00',
      room: 'A',
      capacity: 15,
      price_per_attendee: 500,
      status: 'completed',
      enrollments: [
        { member_id: 1, member_name: 'أ', attended: true, enrolled_at: '' },
        { member_id: 2, member_name: 'ب', attended: true, enrolled_at: '' },
        { member_id: 3, member_name: 'ج', attended: false, enrolled_at: '' },
      ],
    },
  ];
  const res = computeCoachCommissionSummary(coachPct, classes, [
    { id: 'p1', coach_id: 1, coach_name: 'كريم', amount: 100, paid_on: '2027-01-01', recorded_by: 'المدير' },
  ]);
  assert.equal(res.attended_count, 2);
  assert.equal(res.class_revenue, 1000);
  assert.equal(res.earned_total, 300);
  assert.equal(res.balance_due, 200);

  const coachFixed: Coach = { ...coachPct, commission_mode: 'fixed_session', commission_value: 1500 };
  const resFixed = computeCoachCommissionSummary(coachFixed, classes, []);
  assert.equal(resFixed.earned_total, 1500);
});

test('cash shift totals and variance calculate accurately', () => {
  const invoices: Invoice[] = [
    {
      id: 1,
      number: 'INV-1',
      member_id: null,
      user_id: 1,
      subtotal: 1200,
      discount_amount: 200,
      points_redeemed: 0,
      points_earned: 0,
      total: 1000,
      paid_amount: 1000,
      credit_amount: 0,
      payment_method: 'cash',
      status: 'paid',
      created_at: '2027-01-01 10:00:00',
    },
    {
      id: 2,
      number: 'INV-2',
      member_id: 1,
      user_id: 1,
      subtotal: 1500,
      discount_amount: 0,
      points_redeemed: 0,
      points_earned: 0,
      total: 1500,
      paid_amount: 500,
      credit_amount: 1000,
      payment_method: 'mixed',
      status: 'paid',
      created_at: '2027-01-01 12:00:00',
    },
    {
      id: 3,
      number: 'INV-VOID',
      member_id: null,
      user_id: 1,
      subtotal: 500,
      discount_amount: 0,
      points_redeemed: 0,
      points_earned: 0,
      total: 500,
      paid_amount: 500,
      credit_amount: 0,
      payment_method: 'cash',
      status: 'void',
      created_at: '2027-01-01 13:00:00',
    },
  ];
  const totals = computeShiftTotals(
    { opened_at: '2027-01-01 08:00:00', closed_at: '2027-01-01 18:00:00', opening_float: 2000 },
    invoices,
    [{ id: 'e1', date: '2027-01-01', category: 'cleaning', title: 'منظفات', amount: 300 }]
  );
  assert.equal(totals.invoice_count, 2);
  assert.equal(totals.cash_sales, 1500);
  assert.equal(totals.credit_sales, 1000);
  assert.equal(totals.expenses_total, 300);
  assert.equal(totals.expected_cash, 3200);

  assert.deepEqual(computeShiftVariance(3200, 3200), { variance: 0, state: 'balanced' });
  assert.deepEqual(computeShiftVariance(3300, 3200), { variance: 100, state: 'surplus' });
  assert.deepEqual(computeShiftVariance(3050, 3200), { variance: -150, state: 'shortage' });
});

test('backup validation rejects corrupt payloads and summarizes valid ones', () => {
  assert.equal(validateBackupPayload(null).ok, false);
  assert.equal(validateBackupPayload({ foo: 'bar' }).ok, false);
  assert.equal(
    validateBackupPayload({ webDb: { users: [], members: [], plans: [], products: [], invoices: [] } }).ok,
    false
  );
  const okRes = validateBackupPayload({
    backup_version: 2,
    exported_at: '2027-01-01T10:00:00Z',
    webDb: { users: [{ id: 1 }], members: [{ id: 1 }, { id: 2 }], plans: [{}], products: [{}], invoices: [{}], visits: [{}] },
    expenses: [{}],
    ops: { coaches: [{}], classes: [{}], metrics: [], programs: [{}], freezes: [], transfers: [], shifts: [{}] },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.summary?.membersCount, 2);
  assert.equal(okRes.summary?.coachesCount, 1);
  assert.equal(okRes.summary?.shiftsCount, 1);
});
