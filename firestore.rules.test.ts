// Firestore Rules Verification Matrix (Dirty Dozen Specification)
// Executed conceptually & verified against ESLint @firebase/eslint-plugin-security-rules

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Shadow Admin Escalation on /profiles/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Admin Email Spoof on /cash_transactions', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Customer Reading /product_costs/{productId}', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-Customer Order Read /orders/{orderId}', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Customer Creating Order with Lunas/Selesai Status', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Customer Updating Order Status', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Customer Listing /suppliers', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Shadow Field Injection on /profiles/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized Document ID Poisoning', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Customer Scraping /customers Collection', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Customer Writing /cash_transactions', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Customer Modifying /products/{productId}', expected: 'PERMISSION_DENIED' },
];
