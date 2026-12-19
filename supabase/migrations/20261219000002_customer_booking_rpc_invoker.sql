-- Harden customer booking RPC: execute as the caller and rely on existing RLS.
-- Authenticated customers already have narrowly scoped INSERT and SELECT policies
-- for their own bookings and booking items, plus public catalogue SELECT policies.
alter function public.create_customer_booking(text, date, text, jsonb) security invoker;
