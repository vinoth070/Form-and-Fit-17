# Security Specification — FORM & FIT Commerce Platform

## 1. Data Invariants
1. A user cannot self-assign or modify any staff role (`owner`, `admin`, `catalogue_manager`, `order_manager`). Roles exist only in `/staffRoles/{uid}` and are enforced via verified Firebase email bootstrap (`formandfit17@gmail.com` with `email_verified == true`) or owner-issued `/adminInvitations/{inviteId}`.
2. Customers can read/list/write only their own `/users/{uid}` document, `/addresses`, `/cart`, and `/wishlist` subcollections.
3. Public visitors can read only active `/categories`, published `/products`, `/slugRedirects`, `/sizeGuides`, and `/settings/store`. Draft/unpublished/archived products are denied to public callers.
4. Every order created by a customer must have `customerId == request.auth.uid`, `orderStatus == 'placed'`, `paymentStatus` in `['not_started', 'instructions_shown']`, non-negative INR amounts, and `createdAt == request.time`.
5. A customer can NEVER set `paymentStatus = 'verified'`, `orderStatus = 'delivered'`, or modify `totalInr`, `items`, or `verifiedBy`. Only active order staff (`owner`, `admin`, `order_manager`) may verify/reject payments or advance order status.
6. Every manual UPI UTR submission in `/paymentSubmissions` created by a customer must start with `verificationStatus == 'submitted'` and `customerId == request.auth.uid`.
7. Audit logs (`/auditLogs`) are append-only: active staff can create entries referencing their own `actorUid`; no client may update or delete audit logs.
8. Every document ID path variable is guarded by `isValidId()` (`^[a-zA-Z0-9_-]{1,128}$`) on single-document operations. Every string has an explicit `.size()` bound.
9. Every `allow update` validates incoming data via `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)` per action branch.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Self-Role Escalation**: Customer writes `/staffRoles/{ownUid}` with `{ role: 'owner', isActive: true }` -> `PERMISSION_DENIED`.
2. **Email Spoofing**: Unverified account with email `formandfit17@gmail.com` and `email_verified: false` tries to create a product -> `PERMISSION_DENIED`.
3. **Fake Payment Verification (Order)**: Customer updates own `/orders/{id}` setting `{ paymentStatus: 'verified' }` -> `PERMISSION_DENIED`.
4. **Fake Payment Verification (Submission)**: Customer creates `/paymentSubmissions/{id}` with `{ verificationStatus: 'verified' }` -> `PERMISSION_DENIED`.
5. **Price Tampering on Update**: Customer updates own `/orders/{id}` setting `{ totalInr: 1 }` -> `PERMISSION_DENIED`.
6. **Cross-Customer Order Read (IDOR)**: Customer A calls `get` or `list` on Customer B's `/orders/{id}` -> `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Customer creates `/users/{uid}` with extra field `{ isAdmin: true }` -> `PERMISSION_DENIED`.
8. **Draft Product Leak**: Anonymous visitor calls `get` on an unpublished `/products/{draftId}` (`isPublished: false`) -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Attacker creates `/users/{uid}/addresses/<1500-char-id>` -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: Staff member attempts to `delete` or `update` `/auditLogs/{logId}` -> `PERMISSION_DENIED`.
11. **Invitation Hijack**: Customer B attempts to accept an `/adminInvitations/{id}` created for `staff@example.com` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Customer creates `/orders/{id}` with a backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
