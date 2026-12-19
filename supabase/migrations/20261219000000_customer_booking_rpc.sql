-- OBA AgroTech customer booking submission
-- Creates a booking and all requested items atomically for the signed-in customer.
-- Draft migration only: do not apply to the live Supabase project before review.

create or replace function public.create_customer_booking(
  p_delivery_area text,
  p_preferred_delivery_date date,
  p_customer_note text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := auth.uid();
  v_booking_id uuid;
  v_reference text;
  v_item jsonb;
  v_product_id uuid;
  v_quantity numeric;
  v_unit text;
  v_minimum numeric;
  v_availability text;
  v_count integer;
begin
  if v_customer_id is null then
    raise exception 'Sign in before submitting a booking.' using errcode = '28000';
  end if;

  if p_delivery_area is null or length(btrim(p_delivery_area)) < 3 or length(p_delivery_area) > 240 then
    raise exception 'Enter a valid delivery or collection location.';
  end if;

  if p_preferred_delivery_date is not null and p_preferred_delivery_date < current_date then
    raise exception 'Choose today or a future preferred date.';
  end if;

  if p_customer_note is not null and length(p_customer_note) > 1200 then
    raise exception 'Your note is too long.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Select at least one product.';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 20 then
    raise exception 'A booking must contain between 1 and 20 different products.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as x(item)
    where jsonb_typeof(x.item) <> 'object'
       or not (x.item ? 'product_id')
       or not (x.item ? 'quantity')
  ) then
    raise exception 'One or more booking items are invalid.';
  end if;

  if (
    select count(distinct (x.item->>'product_id'))
    from jsonb_array_elements(p_items) as x(item)
  ) <> v_count then
    raise exception 'Remove duplicate products from your booking.';
  end if;

  -- Validate every product against the current public catalogue and its minimum order.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    begin
      v_product_id := (v_item->>'product_id')::uuid;
      v_quantity := (v_item->>'quantity')::numeric;
    exception when others then
      raise exception 'One or more product selections are invalid.';
    end;

    if v_quantity is null or v_quantity <= 0 or v_quantity > 100000000 then
      raise exception 'Enter a valid quantity for every product.';
    end if;

    select p.unit, p.minimum_order_quantity, coalesce(pa.availability_status, 'unknown')
      into v_unit, v_minimum, v_availability
    from public.products p
    join public.suppliers_public s on s.id = p.supplier_id
    left join public.product_availability pa on pa.product_id = p.id
    where p.id = v_product_id
      and p.listing_status = 'published'
      and s.listing_visible = true
      and s.verification_status = 'verified';

    if not found then
      raise exception 'A selected product is no longer available for booking. Refresh the catalogue.';
    end if;

    if v_availability = 'unavailable' then
      raise exception 'A selected product is currently marked unavailable. Refresh the catalogue or contact OBA.';
    end if;

    if v_quantity < v_minimum then
      raise exception 'A quantity is below the minimum order for one of the selected products.';
    end if;
  end loop;

  insert into public.bookings (customer_id, delivery_area, preferred_delivery_date, customer_note)
  values (v_customer_id, btrim(p_delivery_area), p_preferred_delivery_date, nullif(btrim(coalesce(p_customer_note, '')), ''))
  returning id, reference into v_booking_id, v_reference;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;

    select p.unit, coalesce(pa.availability_status, 'unknown')
      into v_unit, v_availability
    from public.products p
    join public.suppliers_public s on s.id = p.supplier_id
    left join public.product_availability pa on pa.product_id = p.id
    where p.id = v_product_id
      and p.listing_status = 'published'
      and s.listing_visible = true
      and s.verification_status = 'verified';

    if v_availability = 'unavailable' then
      raise exception 'A selected product is currently marked unavailable. Refresh the catalogue or contact OBA.';
    end if;

    insert into public.booking_items (booking_id, product_id, quantity, unit)
    values (v_booking_id, v_product_id, v_quantity, v_unit);
  end loop;

  return jsonb_build_object('booking_id', v_booking_id, 'reference', v_reference, 'status', 'request_received');
end;
$$;

revoke all on function public.create_customer_booking(text, date, text, jsonb) from public, anon;
grant execute on function public.create_customer_booking(text, date, text, jsonb) to authenticated;
