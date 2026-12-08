import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qtyText } from '../js/model.js';
import { parseQuantity, validQuantity } from '../js/views/request.js';

const accepted = [
  ['2500', 2500], ['2 500', 2500], ['2\u00a0500', 2500], ['2\u202f500', 2500],
  ['0050', 50], ['+25', 25], ['2,500', 2500], ['2.500', 2500], ['1,000', 1000],
  ['2,5', 2.5], ['2.5', 2.5], ['2,50', 2.5], [2.5, 2.5],
  ['', undefined], [' \t\u00a0', undefined],
];
for (const [typed, expected] of accepted) {
  test(`parseQuantity accepts ${JSON.stringify(typed)}`, () => {
    assert.equal(parseQuantity(typed), expected);
    if (expected !== undefined) assert.equal(validQuantity(expected), true);
  });
}

for (const [typed, expected] of [['5,001', 5001], ['12,500', 12500], ['0', 0], ['-3', -3]]) {
  test(`parseQuantity leaves "${typed}" to the range check`, () => {
    const quantity = parseQuantity(typed);
    assert.equal(quantity, expected);
    assert.equal(validQuantity(quantity), false);
  });
}

for (const typed of ['0,500', '0.500', '1.234,5', '1,234.5', '1,000,000',
  '2,5000', '2.', ',5', "2'500", 'abc']) {
  test(`parseQuantity rejects "${typed}"`, () => {
    assert.equal(parseQuantity(typed), NaN);
  });
}

test('qtyText shows whole quantities without grouping', () => {
  assert.equal(qtyText({A4:2500, A3:50}), 'A4: 2500, A3: 50');
});

test('qtyText explains fractional quantities', () => {
  assert.equal(qtyText({A4:2.5}), 'A4: 2.5 (between 2 and 3)');
});

test('qtyText leaves an empty quantity map blank', () => {
  assert.equal(qtyText({}), '');
});
