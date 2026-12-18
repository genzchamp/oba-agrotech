# OBA AgroTech Admin Console

The admin console lives at `/admin/` and is intentionally not linked from the public navigation.

## Security model
- Browser uses only the Supabase publishable key in `admin/config.js`.
- Sign-in is through Supabase Auth; there is no public sign-up form.
- The Edge Function `admin-api` requires a valid user JWT and checks the trusted `app_metadata.role === "admin"` claim.
- Private supplier contacts and payment records are read/written only by the Edge Function using the server-side Supabase admin client.
- Never place a Supabase secret/service-role key in GitHub, browser code, or `config.js`.
- Admin page is marked `noindex,nofollow`; this is not an access control. Authentication and server authorization are the real protection.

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
5. Open `https://genzchamp.github.io/oba-agrotech/admin/` after the branch is merged and published.

Do not use `user_metadata` for admin roles. Users can edit their own user metadata. Only an owner-controlled `app_metadata` claim is trusted by the backend.

## Current capabilities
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
- Quotation editing/revision workflow, delivery management, refunds, audit event writing, and customer account/booking onboarding are not yet implemented.
- The validation workflow checks admin JavaScript syntax and type-checks the Edge Function when GitHub Actions runs. A workflow run has not yet been observed for this draft.
- Do not accept live orders until the customer-facing booking flow, admin login, email settings, backups, deployment configuration and end-to-end tests are completed.
