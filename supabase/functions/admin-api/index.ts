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
          const profilesById = new Map((profiles.data || []).map((p: any) => [p.id, p]));
          return respond((data || []).map((b: any) => ({
            ...b,
            customer: profilesById.get(b.customer_id) || null,
            quotations: (quotes.data || []).filter((q: any) => q.booking_id === b.id),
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
            const { error: pe } = await db.schema("private").from("supplier_private").upsert({ supplier_id: id, ...p }, { onConflict: "supplier_id" });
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
        if (body.action === "booking.status") {
          const allowed = ["request_received","checking_availability","quoted","awaiting_payment","payment_under_review","confirmed","fulfilling","completed","cancelled","rejected","refunded"];
          if (!allowed.includes(body.status)) return respond({ error: "Invalid booking status." }, 400, originHeader);
          if (body.status === "confirmed") {
            const { data: booking, error: bookingLookupError } = await db.schema("public").from("bookings").select("status").eq("id", body.id).single();
            if (bookingLookupError) throw bookingLookupError;
            if (!["awaiting_payment", "payment_under_review"].includes(booking.status)) {
              return respond({ error: "Only a booking awaiting payment review can be confirmed." }, 409, originHeader);
            }
            const { count, error: paymentCheckError } = await db.schema("private").from("payment_records").select("id", { count: "exact", head: true }).eq("booking_id", body.id).eq("status", "verified");
            if (paymentCheckError) throw paymentCheckError;
            if (!count) return respond({ error: "A booking can only be confirmed after OBA has verified its payment." }, 400, originHeader);
          }
          const { error } = await db.schema("public").from("bookings").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", body.id);
          if (error) throw error;
          return respond({ ok: true }, 200, originHeader);
        }
        if (body.action === "payment.verify") {
          if (typeof body.verified !== "boolean") return respond({ error: "Payment verification decision must be true or false." }, 400, originHeader);
          const { data: payment, error: lookupError } = await db.schema("private").from("payment_records").select("id, booking_id, status").eq("id", body.id).single();
          if (lookupError) throw lookupError;
          if (payment.status !== "pending_verification") return respond({ error: "This payment is no longer awaiting verification." }, 409, originHeader);
          const { data: booking, error: bookingLookupError } = await db.schema("public").from("bookings").select("status").eq("id", payment.booking_id).single();
          if (bookingLookupError) throw bookingLookupError;
          if (body.verified && !["awaiting_payment", "payment_under_review"].includes(booking.status)) {
            return respond({ error: "This booking is not awaiting payment. Its current status must be reviewed before payment can confirm it." }, 409, originHeader);
          }
          const { data: updatedPayment, error } = await db.schema("private").from("payment_records").update({
            status: body.verified ? "verified" : "rejected",
            verified_by: ctx.userClaims?.id,
            verified_at: new Date().toISOString(),
            internal_note: body.internal_note || null,
          }).eq("id", body.id).eq("status", "pending_verification").select("id").maybeSingle();
          if (error) throw error;
          if (!updatedPayment) return respond({ error: "This payment was updated by another request. Refresh and review it again." }, 409, originHeader);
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
