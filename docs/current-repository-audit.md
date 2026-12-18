# OBA AgroTech — Current Repository Audit

**Repository:** `genzchamp/oba-agrotech`  
**Baseline:** `main` at `c8622777dbdb9d726b3352855ec0db27f1eeb2fc`  
**Audit branch:** `foundation/poultry-commerce-blueprint`  
**Audit purpose:** Establish a safe baseline before introducing OBA-managed poultry commerce.

## Confirmed current structure

The repository is a static HTML/CSS/JavaScript site. The root includes the public homepage, shared CSS and JavaScript, Farm OS pages, poultry health assessment pages, profit calculator pages, blog/articles, legal pages, and brand images/icons.

The current homepage still positions OBA primarily around poultry health and farm performance. Its main sections include the poultry-health hero, farm performance systems, poultry health optimization, consultation, digital tools, FHOF, FAQ and contact.

The homepage's current primary navigation links to Home, About, Solutions, Farm Intelligence, FHOF and Contact. There is no marketplace or booking navigation item in the current homepage.

## Existing working entry points to preserve

The homepage currently links to:
- `disease-checker-v2.html` — poultry health assessment
- `broiler-profit-calculator-v2.html` — broiler profit calculator
- `farm-os.html` — OBA Farm OS
- `blog.html` — Farm Intelligence
- Existing FHOF purchase link and WhatsApp/email contact routes

The homepage currently links to `farm-os.html`, not `obafarmos.html`. Both files exist and are separate implementations. Do not assume they are interchangeable.

Older parallel files also exist:
- `disease-checker.html` alongside `disease-checker-v2.html`
- `broiler-profit-calculator.html` alongside `broiler-profit-calculator-v2.html`

The linked v2 tools should be treated as the active public entry points unless live testing shows otherwise. Legacy copies should not be deleted during the first marketplace work.

## Current commerce gap

The current homepage has no marketplace catalogue, supplier records, booking request system, quotation workflow, payment verification, supplier settlement, order tracking or OBA admin dashboard.

The current core JavaScript configures WhatsApp contact links. It does not provide a commerce backend or payment processing.

The current privacy page describes contact information and third-party checkout at a high level; it does not yet describe the customer/supplier data and payment handling required by the proposed managed-booking model. Privacy and terms need a deliberate update before the live commerce launch.

## Safety and implementation implications

1. Keep the existing `main` branch unchanged while the first commerce work is prepared and reviewed.
2. Build the marketplace as additive pages and components first.
3. Keep existing tool URLs and their offline/local behaviour intact.
4. Do not expose supplier private contact details, wholesale prices or internal records in public HTML/JavaScript.
5. Do not implement real payment collection or claim payment verification on a static-only site.
6. A secure backend and admin authentication are required before storing real customer bookings, supplier contacts, payment records or private margins.
7. Until that backend exists, a public enquiry page can collect a request via a controlled OBA channel, but OBA must confirm availability and issue the final quotation privately.
8. Review the two Farm OS implementations before deciding whether to consolidate them. The homepage currently links to `farm-os.html`.

## Immediate next implementation tasks

- Design the public marketplace landing and poultry category/listing experience.
- Define the exact first-release product data fields and booking request fields.
- Create the private operations workflow and supplier onboarding checklist.
- Select a secure backend only after reviewing account access, cost and security.
- Add customer-facing booking, cancellation, payment and refund terms before accepting money through the new flow.
- Run regression checks on the existing homepage, Farm OS, health assessment, calculator and blog before any merge to `main`.
