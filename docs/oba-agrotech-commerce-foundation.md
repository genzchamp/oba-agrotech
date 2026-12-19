# OBA AgroTech — Poultry Commerce Foundation

**Status:** Product foundation / implementation specification  
**Target market:** Nigeria first; designed to expand across Africa  
**Initial commercial focus:** Day-old chicks and pullets, followed by broilers, eggs, feed, health supplies, equipment and farm services.

## 1. Operating decision

OBA AgroTech owns the customer relationship and coordinates each transaction.

- The customer discovers and requests a product through OBA AgroTech.
- OBA confirms availability, price, delivery or collection arrangements with the supplier privately.
- OBA gives the customer one complete price and payment instruction.
- The customer pays OBA AgroTech, not the supplier.
- OBA verifies receipt, confirms the order, coordinates supply and keeps the customer updated.
- OBA pays or settles the supplier under the private supplier agreement.
- OBA records the transaction, supplier cost, OBA margin, delivery costs and final outcome.

Supplier identity may be displayed as a trust/traceability detail (for example, “Supplied by [verified supplier business name]”). Supplier phone numbers, WhatsApp links, personal contacts, private pricing and direct ordering routes must not be exposed on public product pages.

This is an OBA-managed commerce model, not an open directory that sends customers directly to suppliers.

## 2. Customer promise and boundaries

**Customer-facing promise:** One point of contact from enquiry to confirmed supply.

OBA must not display stock as guaranteed until it has been checked with the supplier. Every listing must show an availability label such as:
- Available — recently confirmed
- Limited availability — confirmation required
- Pre-order / booking window
- Temporarily unavailable

The customer must see the full OBA selling price and what it includes. Supplier wholesale cost and OBA margin remain internal. Delivery charges, booking deposits, balance due, refund conditions and any exclusions must be stated before payment.

Do not claim that OBA owns a supplier's farm, hatchery, feed mill or products. Supplier attribution should be accurate and based on permission and verification.

## 3. First release: poultry booking desk

Start with a narrow, manually operated catalogue:
1. Day-old pullets
2. Point-of-lay pullets
3. Day-old broilers (after the first two workflows are stable)

Later catalogue groups:
- Eggs and spent layers
- Feed and feed ingredients
- Vaccines and poultry health supplies
- Drinkers, feeders, cages and equipment
- Farm services, logistics and consultation

Each listing should capture:
- Product name and bird type/strain where applicable
- Supplier business name (public attribution only after verification)
- Location / supply origin at an appropriate level
- Age or production stage
- Minimum order quantity and quantity unit
- Current OBA selling price and currency
- Availability and last-confirmed date
- Booking window / expected supply date
- Pickup or delivery options and location coverage
- Important conditions and product-specific notes
- Real product/farm images where available and authorised

Do not invent prices, availability, hatch dates, vaccination status, certifications or supplier credentials.

## 4. Customer booking journey

1. Customer opens a poultry listing.
2. Customer selects quantity, location and preferred supply date.
3. Customer submits name, phone/WhatsApp, location and any relevant notes.
4. OBA receives the request as **New enquiry**.
5. OBA privately checks supplier stock, price, minimum quantity and timing.
6. OBA sends the customer a confirmed quotation with total amount, payment deadline, delivery/collection terms and cancellation/refund terms.
7. Customer pays OBA using the currently approved payment method.
8. OBA verifies payment from the actual receiving account/provider dashboard. A transfer screenshot alone is not proof of payment.
9. OBA marks the order **Paid — verified**, confirms the supplier arrangement and issues a receipt/reference.
10. OBA coordinates dispatch or collection and updates the customer.
11. Customer confirms receipt; OBA records completion and any issue.

Suggested booking states:
- New enquiry
- Checking supplier
- Quote sent
- Awaiting payment
- Payment submitted — verification pending
- Paid — verified
- Supplier confirmed
- Preparing order
- Dispatched / ready for collection
- Delivered / collected
- Completed
- Cancelled
- Refund pending
- Refunded
- Disputed / needs attention

Only authorised OBA administrators may change payment verification and financial statuses.

## 5. Payment and financial control

### Phase 1 — controlled manual payment

Until a payment gateway is deliberately selected and tested, the site should collect booking requests and present payment instructions only after OBA confirms availability and issues a quote.

- Use an OBA-controlled business receiving account where available.
- Never publish bank details in source code or public product pages.
- Send account details privately on the confirmed quotation/invoice.
- Verify credits from the bank/provider record, not customer-uploaded evidence alone.
- Record amount expected, amount received, transaction reference, date, verification operator and status.
- Keep customer money, supplier settlement, delivery expense, refunds and OBA gross margin separately recorded.
- Do not mark an order paid based only on a screenshot or customer message.
- Do not store card details, PINs, OTPs or banking passwords.

### Later — payment gateway

A gateway may be integrated only after account ownership, fees, settlement timing, refund process, supported business category and Nigerian regulatory/payment requirements have been checked. Use hosted checkout or provider-approved payment flows; never handle raw card credentials.

OBA should be the only payment route shown to the customer. Supplier settlement is a separate private operation.

## 6. Supplier onboarding and protection

Each supplier record should contain private operational details:
- Registered/trading business name and contact person
- Phone and WhatsApp (private)
- Address/location and supply coverage
- Product categories and capacity
- Identity/business verification notes
- References and farm/hatchery evidence where relevant
- Agreed wholesale price, price validity and settlement terms
- Minimum order, lead time, cancellation and replacement terms
- Quality, mortality-on-arrival and delivery responsibilities
- OBA internal rating and incident history
- Agreement/permission to display supplier business name and approved images

Public pages may show the verified business name, approved description, broad location and verification label. Never show private contacts, exact private addresses, wholesale prices, bank details or internal notes.

Supplier verification is a process, not a badge granted automatically. Use “OBA-verified” only after the checks have actually been completed and documented.

## 7. Core system areas

### Public website
- Home / OBA AgroTech overview
- Poultry marketplace
- Day-old chicks
- Pullets
- Broilers
- Eggs
- Feed and supplies (later)
- Farm equipment and services (later)
- How OBA bookings work
- Supplier standards
- Existing farm tools and Farm OS
- About, contact, privacy and terms

### Customer experience
- Booking request form
- Booking reference and status updates
- Quote and payment instructions shared securely
- Order history/account in a later release
- Customer support and issue reporting

### OBA operations dashboard
- Enquiries and bookings
- Customers
- Supplier directory (private)
- Product catalogue and availability
- Quotations and price breakdowns
- Payment verification
- Supplier settlement
- Dispatch / collection tracking
- Refunds and disputes
- Sales, costs and margin reports
- Audit log of sensitive changes

### Supplier workspace — later
Suppliers may submit availability and fulfilment updates, but they do not receive customer contact details by default and do not receive direct customer payments through the platform. OBA controls what is shared for fulfilment.

## 8. Data model for the future backend

Recommended records:
- profiles / roles
- suppliers
- supplier_verification_records
- categories
- products
- product_availability
- price_quotes
- bookings
- booking_items
- payments
- supplier_settlements
- deliveries
- refunds
- reviews
- notifications
- audit_logs

Security rules:
- Public visitors can read only published listings and approved supplier public fields.
- Customers can read only their own bookings, quotes, payment records and updates.
- Suppliers can read only the supplier-specific records explicitly shared with them.
- OBA admin roles control supplier contacts, wholesale costs, payment verification, settlements, refunds and all customer records.
- Never rely on hiding admin buttons in browser JavaScript. Enforce access in the backend/database.
- Keep credentials and service-role keys out of browser code and GitHub.

## 9. Existing assets to preserve

The current repository contains an existing public site and working tools, including:
- Main OBA AgroTech website
- OBA Farm OS pages (two separate implementations currently exist and must be reviewed before choosing a canonical one)
- Poultry health assessment / disease checker versions
- Broiler profit calculator versions
- Farm Intelligence / blog and articles
- Existing brand assets, privacy and terms pages

Do not delete, overwrite, rename or silently replace these tools as part of the marketplace work. First identify which version is linked from the live site and test existing flows. Integrate by adding new pages and navigation carefully; retire duplicates only after a deliberate decision and regression checks.

## 10. Delivery sequence

### Stage 0 — audit and safety
- Keep work on a separate feature branch.
- Confirm live navigation and all working tool entry points.
- Identify duplicate/legacy files and dependencies.
- Capture baseline screenshots and test key tool flows.
- Keep the current main branch unchanged until reviewed.

### Stage 1 — public commerce foundation
- Introduce marketplace entry points without disrupting current services.
- Build mobile-first poultry category and listing pages.
- Add a booking request flow that clearly says OBA confirms stock and sends the final quotation.
- Add “How OBA bookings work” and supplier standards content.
- Keep payment details private and manual at this stage.

### Stage 2 — operational workflow
- Build secure booking intake, quotation, payment verification and fulfilment records.
- Add private supplier and margin management.
- Test role permissions and customer data access before real customer use.

### Stage 3 — backend and accounts
- Select and configure a backend only after confirming account ownership, cost and data/security requirements.
- Add customer accounts and secure notifications when justified.
- Add a payment gateway only after a separate provider and compliance review.

### Stage 4 — Farm OS connection
- Preserve the current offline/local Farm OS experience.
- Define an optional secure sync path only after backup, privacy and conflict-handling rules are tested.
- Do not make existing offline tools depend on a new backend.

### Stage 5 — expansion
- Add additional poultry categories, then other livestock and crop commerce/management when operations can support them.

## 11. Launch readiness checklist

Do not accept live payments until:
- OBA's receiving account and authorised payment-verification process are confirmed.
- Supplier terms and fulfilment responsibilities are documented.
- Product prices, availability and lead times are confirmed for each order.
- Customer-facing terms, privacy notice, cancellation and refund rules are published and reviewed.
- The booking system records a unique reference and a full status history.
- Admin access is protected and tested.
- Customer data is not exposed to other customers or public visitors.
- A complete test booking, payment verification, supplier settlement, delivery and refund scenario has been rehearsed.

## 12. Non-negotiable product principles

- OBA owns the customer experience and coordinates the transaction.
- Supplier contacts and wholesale prices remain private.
- Customer-facing prices and conditions are transparent.
- No fake stock, fake verification, fake reviews or invented supplier claims.
- Payment status is verified by OBA.
- Existing working tools are protected.
- Mobile-first, lightweight and affordable to operate.
- Nigeria first; architecture should not block later expansion.
