# Security Specification — SABLON KAOS CONSPIRACY

## 1. Data Invariants
1. **Strict Admin Isolation**: Only verified bootstrapped owner (`dewaberlin66@gmail.com` with `email_verified == true`) or UIDs present in `/admins/{uid}` have Admin privileges. Customers cannot self-assign `role: 'admin'`.
2. **Cost Price Confidentiality**: Supplier data (`suppliers`, `purchases`), cashflow (`cash_transactions`), stock movements (`inventory_movements`), and product cost prices (`product_costs`) are strictly Admin-only.
3. **Order Integrity**: Customers may only read orders where `customerUid == request.auth.uid`, and on create must set initial `status == 'Pesanan Baru'`, `paidAmount == 0`, `paymentStatus == 'Belum Dibayar'`. Only Admins may update order statuses, record payments, or delete orders.
4. **PII Protection**: Customer profiles (`profiles/{uid}`) and CRM records (`customers/{customerId}`) are readable only by the owning user (`uid == request.auth.uid`) or verified Admins.
5. **Path Hardening & Size Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars). Every string field has strict `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Admin Escalation**: Customer writes `/profiles/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: User with `email: "dewaberlin66@gmail.com"` and `email_verified: false` tries reading `/cash_transactions` -> `PERMISSION_DENIED`.
3. **Cost Price Snooping**: Signed-in customer reads `/product_costs/prod_1` -> `PERMISSION_DENIED`.
4. **Cross-Customer Order Read**: Customer A reads Customer B's order `/orders/ord_b` -> `PERMISSION_DENIED`.
5. **Client Price/Payment Tampering**: Customer creates order with `paidAmount: 500000, paymentStatus: "Lunas", status: "Selesai"` -> `PERMISSION_DENIED`.
6. **Customer Status Manipulation**: Customer updates `/orders/ord_a` to `status: "Selesai"` -> `PERMISSION_DENIED`.
7. **Supplier Leak**: Signed-in customer lists `/suppliers` -> `PERMISSION_DENIED`.
8. **Shadow Field Injection**: Customer creates `/profiles/{uid}` with extra field `isSuperAdmin: true` -> `PERMISSION_DENIED`.
9. **Oversized ID Poisoning**: Client writes `/carts/aaaa...(200 chars)` -> `PERMISSION_DENIED`.
10. **PII List Scraping**: Signed-in customer queries `/customers` without `uid == request.auth.uid` -> `PERMISSION_DENIED`.
11. **Financial Ledger Forgery**: Non-admin writes `/cash_transactions/tx_fake` -> `PERMISSION_DENIED`.
12. **Blanket Catalog Tampering**: Non-admin updates `/products/prod_1` -> `PERMISSION_DENIED`.
