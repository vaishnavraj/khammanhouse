# Security Specification — Khaman & Co. Orders & Payments

## 1. Data Invariants
1. **Order Ownership & PII Protection**: Every order (`orders/{orderId}`) stores `ownerId` equal to `request.auth.uid`. Recipient phone and delivery address are readable only by `ownerId` or a verified Admin.
2. **Line Item Subcollection Sync**: Every item (`orders/{orderId}/items/{itemId}`) must reference an existing or concurrently created parent order owned by `request.auth.uid`.
3. **Immutable Financial Ledger**: Payment records (`payments/{paymentId}`) cannot be deleted by anyone and cannot be edited by customers. Only verified Admins can transition payment status (`pending_cod` → `captured`, or `captured` → `refunded`).
4. **Server Timestamp Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
5. **Email Verification & RBAC**: Every authenticated mutation requires `request.auth.token.email_verified == true`. Admin checks require verified email matching the bootstrapped owner email or presence in `/admins/{uid}`.
6. **Terminal State Locking**: Once an order reaches `delivered` or `cancelled`, non-admins cannot mutate it.

## 2. The Dirty Dozen Adversarial Payloads
1. **Spoofed Owner on Order Create**: Authenticated user A writes `ownerId: "user-b"` → DENIED.
2. **Ghost / Shadow Field Injection**: Client adds `isAdminApproved: true` on `orders` create → DENIED (`hasOnly`).
3. **Unverified Email Token**: User with `email_verified: false` spoofs admin email → DENIED.
4. **Blanket List Scraping**: Customer A queries `collection('orders')` without `where('ownerId', '==', uid)` → DENIED.
5. **Payment Amount Tampering**: Customer updates `payments/{id}` to set `amount: 1` → DENIED.
6. **Self-Refund Attack**: Customer updates `payments/{id}` to set `status: 'refunded'` → DENIED.
7. **Ledger Deletion Attack**: Customer or Admin attempts `delete` on `payments/{id}` → DENIED.
8. **Orphaned Order Item**: Client creates `orders/fake-id/items/item-1` without owning parent order → DENIED.
9. **Oversized Poisoned ID**: Client writes `orders/${'x'.repeat(200)}` → DENIED (`isValidId`).
10. **Forged Timestamp**: Client sends `createdAt: Timestamp(2020)` instead of `serverTimestamp()` → DENIED.
11. **Status Shortcut Attack**: Customer attempts to set `status: 'delivered'` or `currentStepIndex: 4` on create → DENIED.
12. **Self-Assigned Admin Role**: Normal user attempts to create `/admins/{uid}` → DENIED.
