# OBA AgroTech Admin and Customer Console

The admin console lives at `/admin/` and is intentionally not linked from the public navigation. The customer account and booking portal is `/marketplace-account.html`.

## Security model
- Browser pages use only the Supabase publishable key in `admin/config.js`.
- Customer access uses Supabase Auth and Row Level Security. Customers can read only their own profile, bookings, booking items and issued/accepted quotations.
- The customer booking database function derives the customer ID from the signed-in JWT; it never accepts a customer ID from the browser.
- The booking function runs as the signed-in caller under Row Level Security (not SECURITY DEFINER), derives the customer ID from the JWT, validates currently published products, verified/visible suppliers, minimum quantities, availability and item limits, then creates the booking and all booking items atomically.
- The admin Edge Function `admin-api` requires a valid user JWT and checks the trusted `app_metadata.role === "admin"` claim.
- Private supplier contacts and payment records are read/written only by the Edge Function using the server-side Supabase admin client.
- Never place a Supabase secret/service-role key in GitHub, browser code, or `config.js`.
- Admin and customer pages are marked `noindex,nofollow`; this is not access control. Authentication and server authorization are the real protection.

## One-time administrator setup
1. In Supabase Studio for the OBA AgroTech project, open Authentication > Users.
2. Create/invite the owner's account with an email address you control. Use a strong unique password and enable MFA where available.
3. In the SQL Editor, set the trusted app metadata role for that exact Auth user UUID:
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where id = 'REPLACE-WITH-THE-EXACT-USER-UUID';
   ```
4. Sign out and sign back in so the new JWT contains the updated claim.
5. Open `https://genzchamp.github.io/oba-agrotech/admin/` only after the PR is reviewed, merged and published.

Do not use `user_metadata` for admin roles. Users can edit their own user metadata. Only an owner-controlled `app_metadata` claim is trusted by the backend.

## Customer portal configuration
Before publishing the customer portal:
1. The booking RPC migrations `20261219000000_customer_booking_rpc.sql` and `20261219000002_customer_booking_rpc_invoker.sql` have been applied to the separate OBA AgroTech Supabase project and are recorded in migration history. The RPC runs as the signed-in caller under RLS, derives the customer ID from the JWT, validates approved product and supplier status, enforces minimum quantities and rejects products marked unavailable. Anonymous execution is revoked.
2. In Supabase Authentication > URL Configuration, add the exact customer portal URL to the Redirect URLs allowlist: `https://genzchamp.github.io/oba-agrotech/marketplace-account.html`. Keep the existing admin redirect URLs. This exact allowlist entry is required for both email confirmation and password recovery redirects.
3. Confirm the project's email confirmation behaviour and test sign-up, confirmation, sign-in and password reset. The customer page now includes a password-update form for recovery links and enforces a 12-character minimum for new and reset passwords. Do not disable email confirmation just to make testing easier.
4. Publish at least one product only after its supplier has been verified and its public listing is visible. The customer catalogue intentionally shows published products only.
5. Test with a separate ordinary customer account. Confirm that it cannot see another customer's bookings or any supplier private data.

The customer page can create an account, sign in, browse approved products, submit a booking request, and view its own booking history and quotations issued by OBA. It does not accept payment or mark a quotation as accepted. Payment instructions remain an OBA-managed step outside the portal.

## Current admin capabilities
- Overview counts, supplier records (including private contacts), product catalogue, bookings, quotations and payment review.
- Add suppliers; their public listing remains hidden and pending verification.
- Verify suppliers and publish/hide their public business listing.
- Add product drafts and publish/unpublish products.
- Prepare an OBA selling-price quotation from every item in a booking, add delivery cost and validity, then issue it to the customer. The dashboard can copy a customer-ready quotation message for manual sharing and withdraw an unpaid quotation for revision. Expired quotations cannot be used to request payment or verify a payment.
- Move bookings only through permitted stages: availability check, quotation, payment review, confirmation, fulfilment and completion. Cancel/reject actions are limited to appropriate stages.
- Verify payment only when the linked quotation is active, not expired, and the received amount and currency exactly match it, after independently confirming actual credit in OBA's bank/provider account. A screenshot is not proof of settlement.
- Reject an invalid payment submission after checking the account; a booking under payment review returns to awaiting payment so the customer can retry.
- Private supplier fields are allowlisted by the backend; browser input cannot change supplier IDs or write arbitrary private columns.

## Important launch gaps
- No payment gateway is connected; payment records must not be treated as proof until an administrator verifies the actual bank/provider credit.
- No automated supplier payout or customer notification is enabled. Quotations are copied and shared manually by OBA.
- Customer quotation acceptance and payment submission, delivery management, refunds, audit event writing, automated email notifications and end-to-end tests remain future work.
- The GitHub Actions validation workflow checks admin JavaScript syntax, customer portal JavaScript syntax and the admin Edge Function type-check. Validation passed for the latest database-migration revision; the password-recovery UI change and RLS-invoker hardening are awaiting their own run.
- Do not accept live orders until the customer redirect allowlist is configured, customer and admin flows are tested, email settings, backups and deployment configuration are confirmed, and the owner explicitly approves launch.
