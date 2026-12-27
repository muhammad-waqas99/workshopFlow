# workshopFlow

Local workshop management for CNC, laser, modification jobs and counter sales. Each owner has a separate SQLite workspace. The dashboard reads the signed-in workshop's records. Explore demo creates a separate sample workspace.

## Run locally

With Node.js 24 and the locked npm dependencies available, run `npm start`. Open [WorkshopFlow](http://127.0.0.1:3000/). The server listens on loopback. Use `PORT` to change the port and `DB_FILE` to choose a local database. The default file is `workshopFlow.db`. Keep database files out of source control.

[Review notes](reviewNotes.md) cover manual WhatsApp drafts, team receipts, custom catalog labels, partial salary payments and acceptance scenarios.

## Workflow

- Use Catalog or Inventory to add items. A sheet has its own width, length, full rate and rate per square foot. Hardware uses pieces. Use Restock for new purchases. Editing total received corrects cumulative quantity.
- Select **New order** for later pickup. Select **Counter sale** for immediate handover. Click any service or product to put it in the bill. Add additional items the same way. A customer with a phone number is required for pickup or credit. A fully paid counter sale can have an optional walk-in name. One active walk-in receipt counts as one visit.
- Cutting and modification templates take a per-job price when no matching catalog service is configured. Add a service in Catalog to set a default unit and rate. The sample inventory prices only apply to the demo.
- **Quotations** stay pending until approval. Approval checks validity and stock, creates one linked order and preserves the quoted line prices. The approved record stays available in quotation history.
- Use Production to assign operators, update progress or cancel unpaid work. Open Customers for the account statement or the separate walk-in list. A payment recorded from an account goes to the oldest open orders first and then to the opening balance. Invoice-specific payments stay on that invoice. Use Print / Save PDF for customer documents. Posted rates and quantities are locked.
- In Team, the owner can enable or revoke order entry for an employee. A staff login has customer lookup, catalog availability and its own orders. The server denies staff access to admin saves, costs, payroll and payment entry. No default credentials are included.

## Measurement and reporting

- Each active order is billed when created. Orders commit inventory immediately. Discounted sales include unpaid invoices. Pending quotes and cancelled orders are excluded. Reprinting does not post another sale.
- Sheet cuts use width × length × pieces in feet, with proportional stock use rounded up to 0.0001 sheet. This estimates remaining area. Confirm physical offcut fit in the workshop. Customer-supplied material consumes no workshop stock. Restocking retains weighted-average cost. Prices and unit costs are captured on each bill.
- Collections use receipt dates and explicit confirmation. Legacy saved payments count as received unless flagged unconfirmed. Advances are identified in Collections. Cash change does not increase receipts. Outstanding includes opening balances, with receipts applied through the selected date. Undated opening balances are included across periods.
- Estimated profit is sales less direct costs, non-voided expenses and payroll expense. Job cost overrides the catalog estimate for that service line. Payroll expense uses the posting date, falling back to payment date for older runs. Advance recovery reduces net payout only. Salaries reports actual paid amounts. Avoid recording purchases or payroll again as operating expenses.
- Dashboard periods use calendar days including today. Outstanding, low stock and production show current balances and counts. Select a day or metric for details. Reports can be exported to CSV or printed.

## Verification

Run `npm test` for pricing, receipts, payroll, role restrictions, approval, workspace isolation and concurrency. Run `node browserCheck.mjs` for the browser walkthrough. This uses installed Edge on Windows by default. Set `BROWSER_PATH` to a compatible Chromium executable on other systems. The tests use in-memory databases. The browser test writes sample screenshots and PDFs to the ignored `tmp` directory.

## Development boundaries

This is a local, single-branch build with an owner-managed versioned snapshot and server checks on order entry, role boundaries and receipts. It does not provide an audited accounting ledger, separate delivery and invoice posting, credit notes and returns, geometric nesting, comprehensive attendance or multi-branch permissions. Review deployment security, backups, accounting policies and payroll rules before production use.

Use camelCase for custom identifiers and filenames where supported. Keep feature changes and verification together in Git.
