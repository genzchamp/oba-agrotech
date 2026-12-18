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
- Overview counts, supplier records (including private contacts), product catalogue, bookings and payment review.
- Add suppliers; their public listing remains hidden and pending verification.
- Verify suppliers and publish/hide their public business listing.
- Add product drafts and publish/unpublish products.
- Update booking statuses.
- Verify a payment only after independently confirming the actual credit in OBA's bank/provider account. A screenshot is not proof of settlement.

## Important launch gaps
- No payment gateway is connected.
- No automated supplier payout or customer notification is enabled.
- Quotation creation/editing, delivery management, refunds, audit event writing, and full customer account onboarding are not yet implemented in this first admin release.
- Do not accept live orders until the admin account, email settings, customer-facing booking flow, backups and end-to-end access tests are completed.
