/**
 * Security test specification for Khaman & Co. Firestore rules.
 * Covers the 12 adversarial cases documented in security_spec.md.
 * Run with @firebase/rules-unit-testing against the Firestore emulator.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 'DD-01',
    name: 'Spoofed ownerId on order create',
    collection: 'orders/AMD-9001',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().ownerId must match request.auth.uid',
  },
  {
    id: 'DD-02',
    name: 'Ghost field injection (isAdminApproved: true)',
    collection: 'orders/AMD-9002',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidOrder enforces strict hasOnly key allowlist',
  },
  {
    id: 'DD-03',
    name: 'Unverified email spoofing admin account',
    collection: 'payments',
    actor: 'unverified-admin-email',
    expected: 'PERMISSION_DENIED',
    reason: 'isAdmin() mandates request.auth.token.email_verified == true',
  },
  {
    id: 'DD-04',
    name: 'Unscoped blanket list query on orders',
    collection: 'orders',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'allow list requires resource.data.ownerId == request.auth.uid || isAdmin()',
  },
  {
    id: 'DD-05',
    name: 'Customer tampering payment amount after capture',
    collection: 'payments/PAY-1001',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'payments allow update is restricted to isAdmin() with immutable amount',
  },
  {
    id: 'DD-06',
    name: 'Customer self-refund on payment record',
    collection: 'payments/PAY-1001',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'Only verified Admin can transition payment status to refunded',
  },
  {
    id: 'DD-07',
    name: 'Deleting an immutable payment ledger record',
    collection: 'payments/PAY-1001',
    actor: 'admin',
    expected: 'PERMISSION_DENIED',
    reason: 'allow delete: if false protects financial audit trail',
  },
  {
    id: 'DD-08',
    name: 'Orphaned order item referencing unowned order',
    collection: 'orders/AMD-OTHER/items/vati-khaman',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'getAfter(parentOrder).data.ownerId must match request.auth.uid',
  },
  {
    id: 'DD-09',
    name: 'Oversized poisoned document ID (> 128 chars)',
    collection: `orders/${'x'.repeat(200)}`,
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId enforces size() <= 128 and strict regex',
  },
  {
    id: 'DD-10',
    name: 'Forged historical createdAt timestamp',
    collection: 'orders/AMD-9010',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'createdAt and updatedAt must equal request.time',
  },
  {
    id: 'DD-11',
    name: 'Status shortcut to delivered on order create',
    collection: 'orders/AMD-9011',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'create enforces status == confirmed and currentStepIndex == 0',
  },
  {
    id: 'DD-12',
    name: 'Self-assigned admin privilege document',
    collection: 'admins/user-a',
    actor: 'user-a',
    expected: 'PERMISSION_DENIED',
    reason: 'admins allow create requires existing verified isAdmin()',
  },
] as const;
