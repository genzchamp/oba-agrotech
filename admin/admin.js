(() => {
  const cfg = window.OBA_SUPABASE_CONFIG;
  const client = window.supabase?.createClient;
  const loginView = document.getElementById("loginView");
  const appView = document.getElementById("appView");
  const message = document.getElementById("loginMessage");
  const toast = (text) => { const el=document.getElementById("toast"); el.textContent=text; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),3200); };
  if (!cfg || !client) { message.textContent = "The admin app could not load its secure connection."; return; }
  const db = client(cfg.url, cfg.publishableKey, { auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true } });
  let suppliersCache = [];
  let bookingsCache = [];

  async function api(action, body) {
    const { data: sessionData } = await db.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) throw new Error("Your session has expired. Please sign in again.");
    const response = await fetch(cfg.url + "/functions/v1/admin-api" + (body ? "" : "?action=" + encodeURIComponent(action)), {
      method: body ? "POST" : "GET",
      headers: { "Content-Type":"application/json", "apikey":cfg.publishableKey, "Authorization":"Bearer " + token },
      body: body ? JSON.stringify(body) : undefined
    });
    const result = await response.json().catch(()=>({error:"The admin service returned an unreadable response."}));
    if (!response.ok || result?.error) throw new Error(result.error || "Admin request failed.");
    return result;
  }
  function safe(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function statusPill(s) { const c=["verified","published","confirmed","completed","paid"].includes(s)?"":(["pending","request_received","draft","payment_under_review","awaiting_payment"].includes(s)?"warn":"off"); return '<span class="pill '+c+'">'+safe((s||"—").replaceAll("_"," "))+"</span>"; }
  function setTab(tab) {
    document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
    ["bookings","suppliers","products"].forEach(t=>document.getElementById("panel-"+t).hidden=t!==tab);
  }
  async function refreshOverview() {
    const d=await api("overview");
    document.getElementById("statSuppliers").textContent=d.suppliers;
    document.getElementById("statProducts").textContent=d.products;
    document.getElementById("statBookings").textContent=d.bookings;
    document.getElementById("statPayments").textContent=d.pendingPayments;
  }
  async function loadSuppliers() {
    suppliersCache=await api("suppliers");
    const host=document.getElementById("suppliersList");
    host.innerHTML='<table class="data-table"><thead><tr><th>BUSINESS</th><th>REGION</th><th>PRIVATE CONTACT</th><th>STATUS</th><th>VISIBILITY</th><th>ACTION</th></tr></thead><tbody>'+suppliersCache.map(s=>'<tr><td><b>'+safe(s.business_name)+'</b><br><small>'+safe(s.display_name)+'</small></td><td>'+safe(s.region||"—")+'</td><td>'+safe(s.private?.contact_person||"—")+'<br>'+safe(s.private?.phone||"")+'<br>'+safe(s.private?.whatsapp||"")+'</td><td>'+statusPill(s.verification_status)+'</td><td>'+statusPill(s.listing_visible?"visible":"hidden")+'</td><td><div class="row-actions">'+(s.verification_status!=="verified"?'<button data-verify="'+s.id+'">Verify</button>':'')+(s.listing_visible?'<button data-hide="'+s.id+'">Hide</button>':'<button data-show="'+s.id+'" '+(s.verification_status!=="verified"?"disabled":"")+'>Publish</button>')+'</div></td></tr>').join("")+'</tbody></table>' || "No suppliers yet.";
    host.querySelectorAll("[data-verify]").forEach(b=>b.onclick=()=>updateSupplier(b.dataset.verify,{verification_status:"verified"}));
    host.querySelectorAll("[data-show]").forEach(b=>b.onclick=()=>updateSupplier(b.dataset.show,{verification_status:"verified",listing_visible:true}));
    host.querySelectorAll("[data-hide]").forEach(b=>b.onclick=()=>updateSupplier(b.dataset.hide,{listing_visible:false}));
    const select=document.getElementById("productSupplier");
    select.innerHTML='<option value="">Choose supplier</option>'+suppliersCache.map(s=>'<option value="'+s.id+'">'+safe(s.business_name)+'</option>').join("");
  }
  async function updateSupplier(id,fields) { try { await api("",{action:"supplier.update",id,...fields}); toast("Supplier updated."); await Promise.all([loadSuppliers(),refreshOverview()]); } catch(e){toast(e.message);} }
  async function loadProducts() {
    const rows=await api("products");
    document.getElementById("productsList").innerHTML=rows.length?'<table class="data-table"><thead><tr><th>PRODUCT</th><th>SUPPLIER</th><th>TYPE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>'+rows.map(p=>'<tr><td><b>'+safe(p.title)+'</b><br><small>'+safe(p.slug)+'</small></td><td>'+safe(p.suppliers_public?.business_name||"—")+'</td><td>'+safe(p.product_type.replaceAll("_"," "))+'</td><td>'+statusPill(p.listing_status)+'</td><td><div class="row-actions">'+(p.listing_status==="published"?'<button data-unpublish="'+p.id+'">Unpublish</button>':'<button data-publish="'+p.id+'">Publish</button>')+'</div></td></tr>').join("")+'</tbody></table>':'<p class="muted" style="padding:18px">No products yet. Add a product draft after adding a supplier.</p>';
    document.querySelectorAll("[data-publish]").forEach(b=>b.onclick=()=>updateProduct(b.dataset.publish,{listing_status:"published"}));
    document.querySelectorAll("[data-unpublish]").forEach(b=>b.onclick=()=>updateProduct(b.dataset.unpublish,{listing_status:"draft"}));
  }
  async function updateProduct(id,fields){try{await api("",{action:"product.update",id,...fields});toast("Product updated.");await Promise.all([loadProducts(),refreshOverview()]);}catch(e){toast(e.message);}}
  function nextBookingStatuses(status) {
    const map={
      request_received:["checking_availability","cancelled","rejected"],
      checking_availability:["quoted","cancelled","rejected"],
      quoted:["awaiting_payment","cancelled","rejected"],
      awaiting_payment:["payment_under_review","cancelled"],
      payment_under_review:["confirmed","cancelled"],
      confirmed:["fulfilling","cancelled"],
      fulfilling:["completed"]
    };
    return [status,...(map[status]||[])];
  }
  function quoteSummary(b) {
    return (b.quotations||[]).map(q=>{
      const displayStatus=q.status==="issued"&&q.valid_until&&new Date(q.valid_until).getTime()<=Date.now()?"expired":q.status;
      const withdraw=q.status==="issued"&&["quoted","awaiting_payment"].includes(b.status)?'<br><button type="button" class="withdraw-quote" data-withdraw-quote="'+safe(q.id)+'">Withdraw / revise</button>':"";
      return '<div class="quote-summary"><b>'+safe(q.quote_reference)+'</b> · '+statusPill(displayStatus)+'<br><small>OBA total: '+safe(q.total_amount+' '+q.currency)+'</small><br><button type="button" class="copy-quote" data-quote="'+safe(q.id)+'">Copy customer quote</button>'+withdraw+'</div>';
    }).join("");
  }
  function quoteEditor(b) {
    const active=(b.quotations||[]).some(q=>["issued","accepted"].includes(q.status));
    if(active || !["request_received","checking_availability","quoted"].includes(b.status) || !(b.booking_items||[]).length) return "";
    return '<details class="quote-editor"><summary>Prepare OBA quotation</summary><form data-quote-booking="'+safe(b.id)+'">'+
      (b.booking_items||[]).map(i=>'<label>'+safe(i.products?.title||"Requested product")+' · '+safe(i.quantity)+' '+safe(i.unit)+'<input type="number" min="0" step="0.01" required name="price_'+safe(i.id)+'" placeholder="OBA selling price per '+safe(i.unit)+'"></label>').join("")+
      '<label>Delivery fee (NGN)<input type="number" min="0" step="0.01" required name="delivery_fee" value="0"></label>'+
      '<label>Quote valid until (optional)<input type="datetime-local" name="valid_until"></label>'+
      '<button type="submit">Issue quotation</button><small>Enter OBA customer prices only. Supplier costs and internal margins stay private.</small></form></details>';
  }
  async function loadBookings() {
    bookingsCache=await api("bookings");
    const host=document.getElementById("bookingsList");
    if(!bookingsCache.length){host.innerHTML='<p class="muted" style="padding:18px">No booking requests have arrived yet.</p>';return;}
    host.innerHTML='<table class="data-table"><thead><tr><th>REFERENCE</th><th>CUSTOMER</th><th>REQUEST</th><th>DELIVERY</th><th>STATUS</th><th>PAYMENT</th><th>UPDATE</th></tr></thead><tbody>'+bookingsCache.map(b=>'<tr><td><b>'+safe(b.reference)+'</b><br><small>'+new Date(b.created_at).toLocaleDateString()+'</small></td><td>'+safe(b.customer?.display_name || b.customer?.phone || (b.customer_id||"").slice(0,8))+'…</td><td>'+((b.booking_items||[]).map(i=>safe(i.products?.title||"Product")+" × "+safe(i.quantity)).join("<br>")||"—")+'</td><td>'+safe(b.delivery_area)+'</td><td>'+statusPill(b.status)+'</td><td>'+((b.payments||[]).map(p=>{const q=(b.quotations||[]).find(q=>q.id===p.quotation_id);return safe(p.amount+" "+p.currency)+" · "+statusPill(p.status)+(p.payment_reference?"<br><small>Ref: "+safe(p.payment_reference)+"</small>":"")+(q?"<br><small>Quote total: "+safe(q.total_amount+" "+q.currency)+"</small>":"<br><small>No linked quotation</small>");}).join("<br>")||"No payment")+quoteSummary(b)+'</td><td><select data-booking="'+b.id+'"><option value="">Choose…</option>'+nextBookingStatuses(b.status).map(s=>'<option value="'+s+'" '+(b.status===s?"selected":"")+'>'+s.replaceAll("_"," ")+'</option>').join("")+'</select>'+(b.payments||[]).filter(p=>p.status==="pending_verification").map(p=>'<button class="verify-payment" data-payment="'+p.id+'">Verify payment</button><button class="reject-payment" data-payment-reject="'+p.id+'">Reject payment</button>').join("")+quoteEditor(b)+'</td></tr>').join("")+'</tbody></table>';
    host.querySelectorAll("[data-booking]").forEach(s=>s.onchange=async()=>{if(!s.value)return;try{await api("",{action:"booking.status",id:s.dataset.booking,status:s.value});toast("Booking status updated.");await loadBookings();}catch(e){toast(e.message);}});
    host.querySelectorAll("[data-withdraw-quote]").forEach(button=>button.onclick=async()=>{
      if(!confirm("Withdraw this quotation? It will no longer be valid for payment. You can then prepare a revised OBA quotation. Payments under review or already verified cannot be withdrawn."))return;
      try{
        await api("",{action:"quotation.withdraw",id:button.dataset.withdrawQuote});
        toast("Quotation withdrawn. You can prepare a revised quote.");
        await loadBookings();
      }catch(err){toast(err.message);}
    });
    host.querySelectorAll("[data-quote]").forEach(button=>button.onclick=async()=>{
      const booking=bookingsCache.find(b=>(b.quotations||[]).some(q=>q.id===button.dataset.quote));
      const quote=booking?.quotations?.find(q=>q.id===button.dataset.quote);
      if(!booking||!quote)return;
      const lines=(quote.items||[]).map(item=>"- "+item.description+": "+item.quantity+" "+item.unit+" × NGN "+Number(item.unit_price).toLocaleString("en-NG")+" = NGN "+Number(item.line_total).toLocaleString("en-NG"));
      const message=["OBA AgroTech — Official Supply Quotation","Booking: "+booking.reference,"Quotation: "+quote.quote_reference,"",...lines,"","Subtotal: NGN "+Number(quote.subtotal).toLocaleString("en-NG"),"Delivery: NGN "+Number(quote.delivery_fee).toLocaleString("en-NG"),"TOTAL: NGN "+Number(quote.total_amount).toLocaleString("en-NG"),quote.valid_until?"Valid until: "+new Date(quote.valid_until).toLocaleString("en-NG"):"","", "Please confirm acceptance with OBA AgroTech. Payment is made to OBA only using the official payment instructions provided after acceptance."].filter(Boolean).join("\n");
      try{await navigator.clipboard.writeText(message);toast("Customer quotation copied. Share it through OBA's official channel.");}catch(e){toast("Copy is unavailable in this browser. Open the quotation details and copy manually.");}
    });
    host.querySelectorAll("[data-quote-booking]").forEach(form=>form.onsubmit=async e=>{
      e.preventDefault();
      const booking=bookingsCache.find(x=>x.id===form.dataset.quoteBooking);
      if(!booking)return;
      const data=new FormData(form);
      const items=(booking.booking_items||[]).map(item=>({booking_item_id:item.id,unit_price:Number(data.get("price_"+item.id))}));
      const deliveryFee=Number(data.get("delivery_fee"));
      const validLocal=data.get("valid_until");
      if(items.some(item=>!Number.isFinite(item.unit_price)||item.unit_price<0)||!Number.isFinite(deliveryFee)||deliveryFee<0){toast("Please enter valid OBA selling prices and delivery fee.");return;}
      const total=items.reduce((sum,item)=>sum+item.unit_price*Number((booking.booking_items||[]).find(i=>i.id===item.booking_item_id)?.quantity||0),0)+deliveryFee;
      if(total<=0){toast("The quotation total must be greater than zero.");return;}
      if(!confirm("Have you privately confirmed supplier availability and the final OBA selling prices?\n\nThis will issue a customer quotation for NGN "+total.toLocaleString("en-NG",{minimumFractionDigits:2,maximumFractionDigits:2})+". Supplier costs remain private."))return;
      try{
        await api("",{action:"quotation.create",booking_id:booking.id,items,delivery_fee:deliveryFee,valid_until:validLocal?new Date(validLocal).toISOString():null});
        toast("OBA quotation issued. Follow up with the customer to share it.");
        await Promise.all([loadBookings(),refreshOverview()]);
      }catch(err){toast(err.message);}
    });
    host.querySelectorAll("[data-payment-reject]").forEach(button=>button.onclick=async()=>{
      if(!confirm("Reject this payment submission? Only do this after checking the account and confirming that the credit is missing, incorrect or otherwise invalid. The booking will return to awaiting payment."))return;
      try{
        await api("",{action:"payment.verify",id:button.dataset.paymentReject,verified:false,internal_note:"Payment submission rejected after administrator review."});
        toast("Payment rejected. Booking returned to awaiting payment.");
        await Promise.all([loadBookings(),refreshOverview()]);
      }catch(err){toast(err.message);}
    });
    host.querySelectorAll("[data-payment]").forEach(b=>b.onclick=async()=>{const booking=bookingsCache.find(x=>x.payments?.some(p=>p.id===b.dataset.payment));const payment=booking?.payments?.find(p=>p.id===b.dataset.payment);const quote=booking?.quotations?.find(q=>q.id===payment?.quotation_id);const expected=quote?(quote.total_amount+" "+quote.currency):"no linked quotation";const reference=payment?.payment_reference||"not supplied";if(!confirm("Before verifying, check the actual credit in OBA's bank/provider account.\n\nPayment record: "+(payment?.amount||"—")+" "+(payment?.currency||"")+"\nQuotation total: "+expected+"\nPayment reference: "+reference+"\n\nConfirm that the amount and reference match the actual received credit. A screenshot alone is not proof."))return;try{await api("",{action:"payment.verify",id:b.dataset.payment,verified:true,internal_note:"Verified by administrator against account credit."});toast("Payment verified and booking confirmed.");await Promise.all([loadBookings(),refreshOverview()]);}catch(e){toast(e.message);}});
  }
  async function showApp(user) {
    if(user?.app_metadata?.role!=="admin"){await db.auth.signOut();loginView.hidden=false;appView.hidden=true;message.textContent="This account is not authorised as an OBA AgroTech administrator.";return;}
    loginView.hidden=true;appView.hidden=false;
    try{await Promise.all([refreshOverview(),loadBookings(),loadSuppliers(),loadProducts()]);}catch(e){toast(e.message);}
  }
  document.getElementById("forgotPassword").onclick=async()=>{
    const email=document.getElementById("email").value.trim();
    if(!email){message.textContent="Enter your administrator email first.";return;}
    message.textContent="Sending a secure password setup link…";
    const redirectTo=new URL("./index.html",window.location.href).href;
    const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo});
    message.textContent=error?error.message:"If the account is eligible, a password setup link has been sent. Check your inbox.";
  };
  document.getElementById("passwordResetForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const status=document.getElementById("passwordResetMessage");
    const password=document.getElementById("newPassword").value;
    if(password.length<10){status.textContent="Use at least 10 characters.";return;}
    status.textContent="Saving password…";
    const {error}=await db.auth.updateUser({password});
    if(error){status.textContent=error.message;return;}
    status.textContent="Password saved. You can now sign in securely.";
    document.getElementById("passwordResetForm").hidden=true;
    document.getElementById("loginForm").hidden=false;
  });
  document.getElementById("loginForm").addEventListener("submit",async e=>{e.preventDefault();message.textContent="Signing in…";const {data,error}=await db.auth.signInWithPassword({email:document.getElementById("email").value.trim(),password:document.getElementById("password").value});if(error){message.textContent=error.message;return;}await showApp(data.user);});
  document.getElementById("signOut").onclick=async()=>{await db.auth.signOut();appView.hidden=true;loginView.hidden=false;};
  document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
  document.querySelectorAll(".refresh").forEach(b=>b.onclick=async()=>{try{await Promise.all([refreshOverview(),loadBookings(),loadSuppliers(),loadProducts()]);toast("Workspace refreshed.");}catch(e){toast(e.message);}});
  document.getElementById("newSupplierBtn").onclick=()=>document.getElementById("supplierForm").hidden=false;
  document.getElementById("closeSupplier").onclick=()=>document.getElementById("supplierForm").hidden=true;
  document.getElementById("newProductBtn").onclick=()=>document.getElementById("productForm").hidden=false;
  document.getElementById("closeProduct").onclick=()=>document.getElementById("productForm").hidden=true;
  document.getElementById("supplierForm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));try{await api("",{action:"supplier.create",...f});e.currentTarget.reset();e.currentTarget.hidden=true;toast("Supplier saved privately. Not public until verified.");await Promise.all([loadSuppliers(),refreshOverview()]);}catch(err){document.getElementById("supplierMessage").textContent=err.message;}};
  document.getElementById("productForm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));f.minimum_order_quantity=Number(f.minimum_order_quantity);try{await api("",{action:"product.create",...f});e.currentTarget.reset();e.currentTarget.hidden=true;toast("Product draft saved.");await Promise.all([loadProducts(),refreshOverview()]);}catch(err){document.getElementById("productMessage").textContent=err.message;}};
  db.auth.getSession().then(({data})=>{if(data.session)showApp(data.session.user);});
  db.auth.onAuthStateChange((event,session)=>{
    if(event==="PASSWORD_RECOVERY" && session){
      loginView.hidden=false;appView.hidden=true;
      document.getElementById("loginForm").hidden=true;
      document.getElementById("forgotPassword").hidden=true;
      document.getElementById("passwordResetForm").hidden=false;
      message.textContent="Choose a new password for your administrator account.";
    }
    if(!session){appView.hidden=true;loginView.hidden=false;}
  });
})();