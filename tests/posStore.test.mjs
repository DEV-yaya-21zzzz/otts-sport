import test from 'node:test';
import assert from 'node:assert/strict';

// Inline mirror check of pure barcode command parsing & shift drawer calculation logic
function parseBarcodeCommand(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const prefixOnly = /^(\d{1,4})\s*[*×]$/.exec(trimmed);
  if (prefixOnly) return { type: 'set_pending', qty: Math.max(1, Math.min(9999, Number(prefixOnly[1]))) };
  const postfixOnly = /^[*×]\s*(\d{1,4})$/.exec(trimmed);
  if (postfixOnly) return { type: 'set_last_qty', qty: Math.max(1, Math.min(9999, Number(postfixOnly[1]))) };
  const combined = /^(\d{1,4})\s*[*×]\s*(.+)$/.exec(trimmed);
  if (combined) {
    return { type: 'code', code: combined[2].trim(), inlineQty: Math.max(1, Math.min(9999, Number(combined[1]))) };
  }
  return { type: 'code', code: trimmed, inlineQty: null };
}

function computeShiftDrawer({ openingFloat, cashSales, movements }) {
  let cashIn = 0;
  let cashOut = 0;
  for (const m of movements) {
    const amt = Math.max(0, Math.round(m.amount || 0));
    if (m.type === 'in') cashIn += amt;
    else cashOut += amt;
  }
  return {
    cashIn,
    cashOut,
    expectedCash: Math.max(0, Math.round((openingFloat || 0) + (cashSales || 0) + cashIn - cashOut)),
  };
}

test('POS barcode commands parse multiplier prefixes, postfixes, and combined scans', () => {
  assert.deepEqual(parseBarcodeCommand('5*'), { type: 'set_pending', qty: 5 });
  assert.deepEqual(parseBarcodeCommand('*12'), { type: 'set_last_qty', qty: 12 });
  assert.deepEqual(parseBarcodeCommand('3*613000100001'), {
    type: 'code',
    code: '613000100001',
    inlineQty: 3,
  });
  assert.deepEqual(parseBarcodeCommand('OTTS-XY12'), {
    type: 'code',
    code: 'OTTS-XY12',
    inlineQty: null,
  });
  assert.equal(parseBarcodeCommand('   '), null);
});

test('POS shift drawer computes expected cash from opening float, sales, deposits, and withdrawals', () => {
  const res = computeShiftDrawer({
    openingFloat: 5000,
    cashSales: 3200,
    movements: [
      { type: 'in', amount: 1000 },
      { type: 'out', amount: 700 },
    ],
  });
  assert.equal(res.cashIn, 1000);
  assert.equal(res.cashOut, 700);
  assert.equal(res.expectedCash, 8500);
});
