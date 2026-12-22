import assert from 'node:assert/strict';
import { findPosProductByScanCode } from '../../lib/pos/catalog';

const products = [
  { id: 'one', name: 'Pomada', sku: 'POM-001' },
  { id: 'two', name: 'Champô', sku: 'SH-002' },
  { id: 'three', name: 'Sem SKU', sku: null },
];

assert.equal(findPosProductByScanCode(products, 'POM-001')?.id, 'one');
assert.equal(findPosProductByScanCode(products, '  pom-001  ')?.id, 'one');
assert.equal(findPosProductByScanCode(products, 'unknown'), null);
assert.equal(findPosProductByScanCode(products, '   '), null);

const duplicateSku = [
  { id: 'first', sku: 'DUPLICATE' },
  { id: 'second', sku: 'duplicate' },
];
assert.equal(findPosProductByScanCode(duplicateSku, 'DUPLICATE'), null);

console.log(
  'POS catalog QA passed: exact SKU scans, normalization and duplicate protection.',
);
