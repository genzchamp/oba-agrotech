import { withSupabase } from "npm:@supabase/server";

const allowedOrigins = new Set([
  "https://genzchamp.github.io",
  "https://oba-agrotech.pages.dev",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

function headers(origin: string | null) {
  const allowed = origin && allowedOrigins.has(origin) ? origin : "https://genzchamp.github.io";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}

function respond(data: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });

  return await withSupabase({ auth: "user" }, async (request, ctx) => {
    const originHeader = request.headers.get("Origin");
    const role = (ctx.jwtClaims as Record<string, any> | undefined)?.app_metadata?.role;
    if (role !== "admin") return respond({ error: "Administrator access required." }, 403, originHeader);

    const db = ctx.supabaseAdmin;
    try {
      const url = new URL(request.url);
      const action = url.searchParams.get("action") || "";
      if (request.method === "GET") {
        if (action === "overview") {
          const [suppliers, products, bookings, pendingPayments] = await Promise.all([
            db.schema("public").from("suppliers_public").select("id", { count: "exact", head: true }),
            db.schema("public").from("products").select("id", { count: "exact", head: true }),
            db.schema("public").from("bookings").select("id", { count: "exact", head: true }),
            db.schema("private").from("payment_records").select("id", { count: "exact", head: true }).eq("status", "pending_verification"),
          ]);
          const errors = [suppliers, products, bookings, pendingPayments].filter(x => x.error);
          if (errors.length) throw errors[0].error;
          return respond({
            suppliers: suppliers.count ?? 0,
            products: products.count ?? 0,
            bookings: bookings.count ?? 0,
            pendingPayments: pendingPayments.count ?? 0,
          }, 200, originHeader);
        }
        if (action === "suppliers") {
          const { data, error } = await db.schema("public").from("suppliers_public").select("*").order("created_at", { ascending: false });
          if (error) throw error;
          const ids = (data || []).map((s: any) => s.id);
          const { data: privateRows, error: privateError } = ids.length
            ? await db.schema("private").from("supplier_private").select("*").in("supplier_id", ids)
            : { data: [], error: null };
          if (privateError) throw privateError;
          const byId = new Map((privateRows || []).map((r: any) => [r.supplier_id, r]));
          return respond((data || []).map((s: any) => ({ ...s, private: byId.get(s.id) || null })), 200, originHeader);
        }
        if (action === "products") {
          const { data, error } = await db.schema("public").from("products").select("*, suppliers_public(business_name)").order("created_at", { ascending: false });
          if (error) throw error;
          return respond(data || [], 200, originHeader);
        }
        if (action === "bookings") {
          const { data, error } = await db.schema("public").from("bookings").select("*, booking_items(*, products(title, unit))").order("created_at", { ascending: false }).limit(100);
          if (error) throw error;
          const ids = (data || []).map((b: any) => b.id);
          const customerIds = [...new Set((data || []).map((b: any) => b.customer_id).filter(Boolean))];
          const [quotes, payments, profiles] = await Promise.all([
            ids.length ? db.schema("public").from("quotations").select("*").in("booking_id", ids).order("created_at", { ascending: false }) : { data: [], error: null },
            ids.length ? db.schema("private").from("payment_records").select("id, booking_id, quotation_id, amount, currency, payment_method, payment_reference, status, created_at").in("booking_id", ids).order("created_at", { ascending: false }) : { data: [], error: null },
            customerIds.length ? db.schema("public").from("profiles").select("id, display_name, phone").in("id", customerIds) : { data: [], error: null },
          ]);
          if (quotes.error) throw quotes.error;
          if (payments.error) throw payments.error;
          if (profiles.error) throw profiles.error;
          const quoteIds = (quotes.data || []).map((q: any) => q.id);
          const { data: quoteItems, error: quoteItemsError } = quoteIds.length
            ? await db.schema("public").from("quotation_items").select("*").in("quotation_id", quoteIds)
            : { data: [], error: null };
          if (quoteItemsError) throw quoteItemsError;
          const profilesById = new Map((profiles.data || []).map((p: any) => [p.id, p]));
          return respond((data || []).map((b: any) => ({
            ...b,
            customer: profilesById.get(b.customer_id) || null,
            quotations: (quotes.data || []).filter((q: any) => q.booking_id === b.id).map((q: any) => ({
              ...q,
              items: (quoteItems || []).filter((item: any) => item.quotation_id === q.id),
            })),
            payments: (payments.data || []).filter((p: any) => p.booking_id === b.id),
          })), 200, originHeader);
        }
        return respond({ error: "Unknown action." }, 400, originHeader);
      }

      if (request.method === "POST") {
        const body = await request.json();
        if (body.action === "supplier.create") {
          const { data: supplier, error } = await db.schema("public").from("suppliers_public").insert({
            business_name: body.business_name,
            display_name: body.display_name || body.business_name,
            region: body.region || null,
            public_description: body.public_description || null,
            verification_status: "pending",
            listing_visible: false,
          }).select().single();
          if (error) throw error;
          const { error: privateError } = await db.schema("private").from("supplier_private").insert({
            supplier_id: supplier.id,
            contact_person: body.contact_person || null,
            phone: body.phone || null,
            whatsapp: body.whatsapp || null,
            email: body.email || null,
            physical_address: body.physical_address || null,
            internal_notes: body.internal_notes || null,
          });
          if (privateError) {
            await db.schema("public").from("suppliers_public").delete().eq("id", supplier.id);
            throw privateError;
          }
          return respond({ ok: true, id: supplier.id, message: "Supplier saved privately. Listing remains hidden until verified." }, 201, originHeader);
        }
        if (body.action === "supplier.update") {
          const { id, private: p, ...publicFields } = body;
          const allowed = ["business_name", "display_name", "region", "public_description", "verification_status", "listing_visible"];
          const patch: Record<string, unknown> = {};
          for (const key of allowed) if (key in publicFields) patch[key] = publicFields[key];
          const { data: existingSupplier, error: supplierLookupError } = await db.schema("public").from("suppliers_public").select("verification_status, listing_visible").eq("id", id).single();
          if (supplierLookupError) throw supplierLookupError;
          const nextVerification = patch.verification_status ?? existingSupplier.verification_status;
          const nextVisibility = patch.listing_visible ?? existingSupplier.listing_visible;
          if (nextVerification !== "verified" && nextVisibility === true) {
            return respond({ error: "A supplier must be verified before its listing can be made public." }, 400, originHeader);
          }
          if (nextVerification !== "verified") patch.listing_visible = false;
          const { error } = await db.schema("public").from("suppliers_public").update(patch).eq("id", id);
          if (error) throw error;
          if (p) {
            const privateAllowed = ["contact_person", "phone", "whatsapp", "email", "physical_address", "internal_notes"];
            const privatePatch: Record<string, unknown> = { supplier_id: id };
            for (const key of privateAllowed) if (key in p) privatePatch[key] = p[key];
            const { error: pe } = await db.schema("private").from("supplier_private").upsert(privatePatch, { onConflict: "supplier_id" });
            if (pe) throw pe;
          }
          return respond({ ok: true }, 200, originHeader);
        }
        if (body.action === "product.create") {
          const { data, error } = await db.schema("public").from("products").insert({
            supplier_id: body.supplier_id,
            category_id: body.category_id || null,
            slug: body.slug,
            title: body.title,
            description: body.description || null,
            product_type: body.product_type,
            unit: body.unit || "unit",
            minimum_order_quantity: body.minimum_order_quantity || 1,
            listing_status: "draft",
          }).select().single();
          if (error) throw error;
          return respond({ ok: true, product: data }, 201, originHeader);
        }
        if (body.action === "product.update") {
          const { id, ...fields } = body;
          const allowed = ["title", "description", "product_type", "unit", "minimum_order_quantity", "listing_status", "featured", "category_id", "slug"];
          const patch: Record<string, unknown> = {};
          for (const key of allowed) if (key in fields) patch[key] = fields[key];
          if (patch.listing_status === "published") {
            const { data: product, error: productLookupError } = await db.schema("public").from("products").select("id, suppliers_public(verification_status, listing_visible)").eq("id", id).single();
            if (productLookupError) throw productLookupError;
            const supplier = product?.suppliers_public as { verification_status?: string; listing_visible?: boolean } | null;
            if (!supplier || supplier.verification_status !== "verified" || supplier.listing_visible !== true) {
              return respond({ error: "This product cannot be published until its supplier is verified and publicly listed." }, 400, originHeader);
            }
          }
          const { error } = await db.schema("public").from("products").update(patch).eq("id", id);
          if (error) throw error;
          return respond({ ok: true }, 200, originHeader);
        }
        if (body.action === "quotation.create") {
          const bookingId = body.booking_id;
          const deliveryFee = Number(body.delivery_fee ?? 0);
          const validUntil = body.valid_until ? new Date(body.valid_until) : null;
          if (typeof bookingId !== "string" || !bookingId) return respond({ error: "A booking is required." }, 400, originHeader);
          if (!Number.isFinite(deliveryFee) || deliveryFee < 0) return respond({ error: "Delivery fee must be a valid non-negative amount." }, 400, originHeader);
          if (body.valid_until && (!validUntil || Number.isNaN(validUntil.getTime()) || validUntil.getTime() <= Date.now())) return respond({ error: "Quotation validity must be a future date and time." }, 400, originHeader);
          if (!Array.isArray(body.items) || body.items.length === 0) return respond({ error: "At least one booking item is required." }, 400, originHeader);
          if (new Set(body.items.map((item: any) => item.booking_item_id)).size !== body.items.length) return respond({ error: "Each booking item must appear only once in the quotation." }, 400, originHeader);
          const { data: booking, error: bookingError } = await db.schema("public").from("bookings").select("id, status, currency").eq("id", bookingId).single();
          if (bookingError) throw bookingError;
          if (!["request_received", "checking_availability", "quoted"].includes(booking.status)) {
            return respond({ error: "A quotation can only be prepared for a booking still being checked or quoted." }, 409, originHeader);
          }
          const { data: activeQuotes, error: activeQuoteError } = await db.schema("public").from("quotations").select("id").eq("booking_id", bookingId).in("status", ["issued", "accepted"]);
          if (activeQuoteError) throw activeQuoteError;
          if (activeQuotes?.length) return respond({ error: "This booking already has an active quotation. Withdraw or expire it before issuing a replacement." }, 409, originHeader);
          const { data: bookingItems, error: itemsError } = await db.schema("public").from("booking_items").select("id, product_id, quantity, unit, products(title)").eq("booking_id", bookingId);
          if (itemsError) throw itemsError;
          const itemMap = new Map((bookingItems || []).map((item: any) => [item.id, item]));
          if (body.items.length !== itemMap.size) return respond({ error: "The quotation must include every item in this booking." }, 400, originHeader);
          const quoteItems = [];
          let subtotal = 0;
          for (const input of body.items) {
            const source = itemMap.get(input.booking_item_id) as any;
            const unitPrice = Number(input.unit_price);
            if (!source || !Number.isFinite(unitPrice) || unitPrice < 0) return respond({ error: "Each booking item needs a valid non-negative OBA selling price." }, 400, originHeader);
            const lineTotal = Number(source.quantity) * unitPrice;
            if (!Number.isFinite(lineTotal)) return respond({ error: "A quotation line total is invalid." }, 400, originHeader);
            subtotal += lineTotal;
            quoteItems.push({
              description: source.products?.title || "Requested product",
              quantity: source.quantity,
              unit: source.unit,
              unit_price: unitPrice,
              line_total: lineTotal,
            });
          }
          const totalAmount = subtotal + deliveryFee;
          if (!Number.isFinite(totalAmount) || totalAmount <= 0) return respond({ error: "The quotation total must be greater than zero." }, 400, originHeader);
          const { data: quote, error: quoteError } = await db.schema("public").from("quotations").insert({
            booking_id: bookingId,
            status: "draft",
            currency: booking.currency || "NGN",
            subtotal,
            delivery_fee: deliveryFee,
            total_amount: totalAmount,
            valid_until: validUntil ? validUntil.toISOString() : null,
          }).select().single();
          if (quoteError) throw quoteError;
          const { error: quoteItemsError } = await db.schema("public").from("quotation_items").insert(quoteItems.map(item => ({ quotation_id: quote.id, ...item })));
          if (quoteItemsError) {
            await db.schema("public").from("quotations").delete().eq("id", quote.id);
            throw quoteItemsError;
          }
          const { data: issuedQuote, error: issueError } = await db.schema("public").from("quotations").update({ status: "issued", issued_at: new Date().toISOString() }).eq("id", quote.id).eq("status", "draft").select().single();
          if (issueError || !issuedQuote) {
            await db.schema("public").from("quotations").delete().eq("id", quote.id);
            if (issueError) throw issueError;
            return respond({ error: "The quotation could not be issued. Please refresh and try again." }, 409, originHeader);
          }
          const { error: bookingUpdateError } = await db.schema("public").from("bookings").update({ status: "quoted", updated_at: new Date().toISOString() }).eq("id", bookingId);
          if (bookingUpdateError) {
            await db.schema("public").from("quotations").update({ status: "withdrawn" }).eq("id", quote.id);
            throw bookingUpdateError;
          }
          return respond({ ok: true, quotation: issuedQuote, message: "OBA quotation issued. Confirm the customer has received the quote and payment instructions before changing the booking to awaiting payment." }, 201, originHeader);
        }
        if (body.action === "quotation.withdraw") {
          const { data: quote, error: quoteLookupError } = await db.schema("public").from("quotations").select("id, booking_id, status").eq("id", body.id).single();
          if (quoteLookupError) throw quoteLookupError;
          if (!["issued", "draft"].includes(quote.status)) return respond({ error: "Only an issued or draft quotation can be withdrawn." }, 409, originHeader);
          const { count, error: paymentCheckError } = await db.schema("private").from("payment_records").select("id", { count: "exact", head: true }).eq("quotation_id", quote.id).in("status", ["pending_verification", "verified"]);
          if (paymentCheckError) throw paymentCheckError;
          if (count) return respond({ error: "This quotation has a payment under review or already verified. Resolve the payment before withdrawing it." }, 409, originHeader);
          const { data: withdrawn, error: withdrawError } = await db.schema("public").from("quotations").update({ status: "withdrawn" }).eq("id", quote.id).in("status", ["issued", "draft"]).select("id").maybeSingle();
          if (withdrawError) throw withdrawError;
          if (!withdrawn) return respond({ error: "The quotation changed before it could be withdrawn. Refresh and try again." }, 409, originHeader);
          const { error: bookingUpdateError } = await db.schema("public").from("bookings").update({ status: "quoted", updated_at: new Date().toISOString() }).eq("id", quote.booking_id).eq("status", "awaiting_payment");
          if (bookingUpdateError) throw bookingUpdateError;
          return respond({ ok: true }, 200, originHeader);
        }
        if (body.action === "booking.status") {
          const transitions: Record<string, string[]> = {
            request_received: ["checking_availability", "cancelled", "rejected"],
            checking_availability: ["quoted", "cancelled", "rejected"],
            quoted: ["awaiting_payment", "cancelled", "rejected"],
            awaiting_payment: ["payment_under_review", "cancelled"],
            payment_under_review: ["confirmed", "awaiting_payment", "cancelled"],
            confirmed: ["fulfilling", "cancelled"],
            fulfilling: ["completed"],
          };
          const { data: booking, error: bookingLookupError } = await db.schema("public").from("bookings").select("status").eq("id", body.id).single();
          if (bookingLookupError) throw bookingLookupError;
          if (!(transitions[booking.status] || []).includes(body.status)) {
            return respond({ error: "That booking status change is not allowed from its current stage." }, 409, originHeader);
          }
          if (body.status === "awaiting_payment") {
            const { data: activeQuotes, error: quoteCheckError } = await db.schema("public").from("quotations").select("id, valid_until").eq("booking_id", body.id).in("status", ["issued", "accepted"]);
            if (quoteCheckError) throw quoteCheckError;
            const hasValidQuote = (activeQuotes || []).some((quote: any) => !quote.valid_until || new Date(quote.valid_until).getTime() > Date.now());
            if (!hasValidQuote) return respond({ error: "Issue a current OBA quotation before requesting payment." }, 409, originHeader);
          }
          if (body.status === "payment_under_review") {
            const { count, error: paymentCheckError } = await db.schema("private").from("payment_records").select("id", { count: "exact", head: true }).eq("booking_id", body.id).eq("status", "pending_verification");
            if (paymentCheckError) throw paymentCheckError;
            if (!count) return respond({ error: "There is no payment awaiting review for this booking." }, 409, originHeader);
          }
          if (body.status === "confirmed") {
            const { count, error: paymentCheckError } = await db.schema("private").from("payment_records").select("id", { count: "exact", head: true }).eq("booking_id", body.id).eq("status", "verified");
            if (paymentCheckError) throw paymentCheckError;
            if (!count) return respond({ error: "A booking can only be confirmed after OBA has verified its payment." }, 400, originHeader);
          }
          const { error } = await db.schema("public").from("bookings").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", body.id).eq("status", booking.status);
          if (error) throw error;
          return respond({ ok: true }, 200, originHeader);
        }
        if (body.action === "payment.verify") {
          if (typeof body.verified !== "boolean") return respond({ error: "Payment verification decision must be true or false." }, 400, originHeader);
          const { data: payment, error: lookupError } = await db.schema("private").from("payment_records").select("id, booking_id, quotation_id, amount, currency, status").eq("id", body.id).single();
          if (lookupError) throw lookupError;
          if (payment.status !== "pending_verification") return respond({ error: "This payment is no longer awaiting verification." }, 409, originHeader);
          const { data: booking, error: bookingLookupError } = await db.schema("public").from("bookings").select("status").eq("id", payment.booking_id).single();
          if (bookingLookupError) throw bookingLookupError;
          if (body.verified && !["awaiting_payment", "payment_under_review"].includes(booking.status)) {
            return respond({ error: "This booking is not awaiting payment. Its current status must be reviewed before payment can confirm it." }, 409, originHeader);
          }
          if (body.verified) {
            if (!payment.quotation_id) return respond({ error: "This payment is not linked to an OBA quotation and cannot confirm the booking." }, 409, originHeader);
            const { data: quote, error: quoteLookupError } = await db.schema("public").from("quotations").select("id, total_amount, currency, status, valid_until").eq("id", payment.quotation_id).eq("booking_id", payment.booking_id).single();
            if (quoteLookupError) throw quoteLookupError;
            if (!["issued", "accepted"].includes(quote.status) || (quote.valid_until && new Date(quote.valid_until).getTime() <= Date.now()) || Number(payment.amount) !== Number(quote.total_amount) || payment.currency.trim() !== quote.currency.trim()) {
              return respond({ error: "The payment amount or currency does not exactly match the active OBA quotation. Review it manually before verification." }, 409, originHeader);
            }
          }
          const { data: updatedPayment, error } = await db.schema("private").from("payment_records").update({
            status: body.verified ? "verified" : "rejected",
            verified_by: ctx.userClaims?.id,
            verified_at: new Date().toISOString(),
            internal_note: body.internal_note || null,
          }).eq("id", body.id).eq("status", "pending_verification").select("id").maybeSingle();
          if (error) throw error;
          if (!updatedPayment) return respond({ error: "This payment was updated by another request. Refresh and review it again." }, 409, originHeader);
          if (!body.verified && booking.status === "payment_under_review") {
            const { data: resetBooking, error: resetError } = await db.schema("public").from("bookings").update({ status: "awaiting_payment", updated_at: new Date().toISOString() }).eq("id", payment.booking_id).eq("status", "payment_under_review").select("id").maybeSingle();
            if (resetError || !resetBooking) {
              const { error: rollbackError } = await db.schema("private").from("payment_records").update({ status: "pending_verification", verified_by: null, verified_at: null, internal_note: null }).eq("id", body.id).eq("status", "rejected");
              if (rollbackError) throw rollbackError;
              if (resetError) throw resetError;
              return respond({ error: "The booking changed during rejection. The payment was returned to pending review; refresh and try again." }, 409, originHeader);
            }
          }
          if (body.verified) {
            const { data: updatedBooking, error: bookingError } = await db.schema("public").from("bookings").update({ status: "confirmed", updated_at: new Date().toISOString() }).eq("id", payment.booking_id).in("status", ["awaiting_payment", "payment_under_review"]).select("id").maybeSingle();
            if (bookingError || !updatedBooking) {
              const { error: rollbackError } = await db.schema("private").from("payment_records").update({ status: "pending_verification", verified_by: null, verified_at: null, internal_note: null }).eq("id", body.id).eq("status", "verified");
              if (rollbackError) throw rollbackError;
              if (bookingError) throw bookingError;
              return respond({ error: "The booking status changed during verification. The payment was returned to pending review; refresh before trying again." }, 409, originHeader);
            }
          }
          return respond({ ok: true }, 200, originHeader);
        }
        return respond({ error: "Unknown action." }, 400, originHeader);
      }
      return respond({ error: "Method not allowed." }, 405, originHeader);
    } catch (error) {
      console.error("admin-api error", error);
      return respond({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500, origin);
    }
  })(req);
});
