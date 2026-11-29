const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./load-source.cjs');
const { whatsappOrderMessage } = loadSource('lib/supplier-orders');

test('WhatsApp order: one simple numbered line per product — product - quantity - supplier - price', () => {
  const message = whatsappOrderMessage({ supplierName: 'Example Veg', currency: 'GBP', lines: [{ name: 'Red onion 10kg', quantity: 2, unitPrice: 10.5 }, { name: 'Mint', quantity: 8, unitPrice: 0.6 }] }, 'Example Bistro Ltd', 'PO-0001');
  assert.equal(message, 'Order PO-0001 · Example Bistro Ltd\n1: Red onion 10kg - 2 - Example Veg - £10.50\n2: Mint - 8 - Example Veg - £0.60');
  assert.equal(whatsappOrderMessage({ supplierName: 'S', lines: [{ name: 'Item', quantity: 1 }] }), 'Order\n1: Item - 1 - S');
});
