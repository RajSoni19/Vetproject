const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./load-source.cjs');
const { appArea } = loadSource('lib/server/saas/request-context');
const { modulesInput } = loadSource('lib/server/saas/team');

test('API paths that belong only to ORS or only to VAT; shared records belong to both', () => {
  for (const p of ['/api/ors/purchase-orders', '/api/ors/shopping/cart', '/api/business/price-comparison', '/api/business/supplier-orders', '/api/business/supplier-orders/abc']) assert.equal(appArea(p), 'ors', p);
  for (const p of ['/api/business/vat-report', '/api/business/invoice-report', '/api/business/analytics']) assert.equal(appArea(p), 'vat', p);
  for (const p of ['/api/business/invoices', '/api/business/contacts', '/api/business/documents', '/api/business/invoice-extract', '/api/business/payable-invoices', '/api/business/company-contact', '/api/business/transliterate', '/api/business/supplier-prices']) assert.equal(appArea(p), null, p);
});

test('team access input: missing means both; only VAT and/or ORS are accepted', () => {
  assert.deepEqual(modulesInput(undefined), ['vat', 'ors']);
  assert.deepEqual(modulesInput(['ors']), ['ors']);
  assert.deepEqual(modulesInput(['ors', 'vat']), ['vat', 'ors']);
  for (const bad of [[], ['pos'], ['vat', 'vat'], 'vat', ['vat', 'ors', 'x']]) assert.throws(() => modulesInput(bad), /Choose VAT, ORS or both/);
});
