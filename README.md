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
- **Catalog → Browse by category** shows items by group. Deleting removes a saved item from checkout and regular lists. Restore it from **Catalog → Deleted items**. Its history, quantities and SKU are retained.
- In Team, the owner can enable or revoke order entry for an employee. A staff login has customer lookup, catalog availability and its own orders. The server denies staff access to admin saves, costs, payroll and payment entry. No default credentials are included.

## Measurement and reporting

- Each active order is billed when created. Orders commit inventory immediately. Discounted sales include unpaid invoices. Pending quotes and cancelled orders are excluded. Reprinting does not post another sale.
- Sheet cuts use width × length × pieces in feet, with proportional stock use rounded up to 0.0001 sheet. This estimates remaining area. Confirm physical offcut fit in the workshop. Customer-supplied material consumes no workshop stock. Restocking retains weighted-average cost. Prices and unit costs are captured on each bill.
- Collections use receipt dates and explicit confirmation. Legacy saved payments count as received unless flagged unconfirmed. Advances are identified in Collections. Cash change does not increase receipts. Outstanding includes opening balances, with receipts applied through the selected date. Undated opening balances are included across periods.
- Estimated profit is sales less direct costs, non-voided expenses and payroll expense. Job cost overrides the catalog estimate for that service line. Payroll expense uses the posting date, falling back to payment date for older runs. Advance recovery reduces net payout only. Salaries reports actual paid amounts. Avoid recording purchases or payroll again as operating expenses.
- Dashboard periods use calendar days including today. Outstanding, low stock and production show current balances and counts. Select a day or metric for details. Reports can be exported to CSV or printed.

## Catalog and order entry

Use **Catalog → Browse by category** to open a category, see its subcategories and edit items. **Categories & types** creates reusable labels. A subcategory belongs to its selected parent. Add a sheet under **New sheet** with its own SKU, type, width, length, stock and both selling rates. A sheet type uses the existing product type field. Each stocked variant has its own SKU. Add services under **New service**, ordinary products under **New product**, or use **Add item** and select the type. Archived items retain history.

**New order** accepts mixed goods and services for pickup. **Cutting and Modification Services** opens a service-first pickup order, requires at least one service and allows extra goods. Both go to the same orders, production, inventory and payment records. Counter sales and quotations keep their separate workflows.

## Offline work and sync

1. Use the same browser profile and URL each time. Open the app while the local server is running, sign in, and allow the first page load to finish. The service worker stores static files only. The active workspace and queue are stored separately in IndexedDB per installation, workshop and role identity. Use a current browser with service workers, Web Locks and IndexedDB enabled.
2. The current signed-in workspace remains available for offline reload until the existing 24-hour session expires. Normal workshop entry, printing and date exports use local data. Sign-in, sign-out, staff login management and signed full backups require the local server. Access revocation cannot reach an offline browser until it reconnects. Reconnect and sign in to the same account after expiry. Demo sessions have no reusable sign-in.
3. Keep the app open or reopen it to sync. The header shows the queue size. Click it to review pending entries, download a device copy or retry. Sync goes to the existing same-origin SQLite server only. Internet access alone cannot start the local server. Offline numbers and stock availability are provisional until acknowledged. A browser may suspend background tabs.
4. Writes replay in order with their original work date, identity, expected revision and request ID. The server can acknowledge a retry of its last committed write. Older stale requests stop for review. Each acknowledgement removes one queued action. Browser locks serialize writes across tabs. Refresh stale tabs before continuing.
5. If another writer changed the workspace, use **Conflict → Compare records**. Compare both downloads, including the pending queue. The screen shows up to 30 differing records by ID. Keep pending changes until reviewed. Choosing the server copy requires downloading local changes and confirming. It archives a copy under **Previous conflicts** on this device. Manually re-enter only missing work after checking invoice IDs, payments and stock. Concurrent offline edits have no automatic merge.

Use a private browser profile on a trusted device. Local data, conflict archives and downloaded files are unencrypted and may contain personal and financial information. Clearing site data, storage eviction, private browsing or losing the device can remove unsynced work. Avoid switching accounts or clearing storage until sync finishes.

## Backups and recovery

- Admins can create multiple **Backups → Create & download** versions. Each JSON includes all workshop business records. The server stores a separate snapshot and signs the download for this workshop and database. Account credentials, access settings and pending device queues are excluded. Keep downloads private.
- Sync all other devices first. Preview a saved version or select a signed full file from this installation. Check the workshop, date, revision and counts, then explicitly confirm replacement. The server stores a safety snapshot in the same transaction, increments the revision and removes login access for missing or changed employee identities. Review staff access after a restore.
- **Date range** downloads JSON for the last 7 or 30 days, the previous calendar month or custom inclusive dates. It includes period metrics, linked invoices with all their payments, quotations, receipts, expenses, purchases, staff advances, payroll, salary payments and relevant directory records. Metrics use transaction dates. Balances use the end date. Linked documents, stock and catalog labels reflect their current versions. Older undated edits cannot be reconstructed. A date export or device copy is for review and manual recovery only.
- Full file restore requires the original database signing key. For recovery from loss of the whole machine, separately protect a consistent copy of the entire SQLite database including its keys and accounts. Stored snapshots share the original disk and accumulate until managed separately. The server accepts workspaces up to 15 million JSON characters and requests up to 16 million characters.

## Daily operations

- **Dashboard → Add & manage** opens stock, supplier, customer, employee, rate, access, expense and backup actions. **Sell products** starts an immediate handover filtered to goods. New order, quotation and service jobs have All, Products and Services controls. Switching sections keeps the basket.
- **Services → New preset** starts at Modification with hourly billing and a 60 minute starting duration. Enter a positive selling rate in PKR per hour, default minutes, optional machine and job instructions. Save & add another or Copy creates a new SKU. Five, six or more variants can use one operation. The duration is editable per order. A 75 minute entry at Rs 1,200/hour charges Rs 1,500. Each timed line rounds to two currency decimals. Existing service units and posted invoice prices are retained. Copy an already used preset to change its unit.
- **Team** shows the workshop admin and the employee login controls. The existing owner identity is the admin. Enable login on an employee to grant the limited staff role. Separate named staff access remains supported. There is no shared password. Staff see their orders, item availability and selling rates. They can submit pickup orders, service jobs and counter sales to **Approvals**. The admin reviews requests, confirms money received and approves or rejects. Pending or rejected requests do not create invoices, customers, stock commitments, sales, balances or profit. Approval uses the submitted prices and costs, rechecks stock, and posts on the approval date. Walk-in sales need full payment. Saved customers with a phone number may have a balance. Requests from an offline device arrive after sync. Check History for the decision and linked invoice. Only admins change catalog prices and quantities, collect payments, view workshop ledgers, manage staff or access backups. Staff sales use the configured catalog rate. Revoke access to invalidate connected sessions.
- Employee recommendations are private, dated follow-up notes with completion outcomes. They do not change salary. Edit the monthly base on the employee record. The employee statement shows base changes, advance recovery, deductions and payments. Payroll supports a deduction reason and explicit partial or full payment confirmations. Private recommendations stay out of payslips.
- **Inventory** has active, low-stock and archived views. Add a product, sheet or other stock item, then use Restock for receipts. Open an item to see receipts, commitments, cancellation releases and count adjustments. Count the quantity available after active orders. An adjustment requires a reason. The current balance uses received stock less active orders. Older opening amounts are reconstructed from total received. Legacy entries lacking an event sequence can only be ordered by date.
- **Ledger** shows customer charges, confirmed payments, prior balance and running receivables. Filter by date and customer or walk-ins. Open an invoice or customer record to manage that source. The separate money view tracks receipts less posted expenses, salary payments and advance issues across methods. It excludes purchase receipts with no payment confirmation. It is an operational view without a verified opening bank or cash balance.

## Automatic daily backups

The local Node server checks on startup and every minute. The first check of each local calendar day saves a signed, full business snapshot per workshop. Opening the Backups screen also checks for a missing copy. The default destination is `workshopFlow.db.daily.db` beside the main database. A custom `DB_FILE` receives the suffix `.daily.db`. In-memory tests use separate in-memory storage. The latest 30 distinct days with snapshots are kept for each workspace. Manual and pre-restore snapshots in the primary database have no automatic expiry.

Use **Backups → Daily history** to download or preview a restore. Verify daily status after restarting the server. The first snapshot stays fixed for the day. Changes made later reach the next daily copy after syncing. Use Create & download for an immediate snapshot. Missed days cannot be recreated when the computer was off. No external database, background OS task or off-device storage is configured. A separate local file shares the machine's failure risk. Restore requires the signing key in the original database. Keep an independent, protected backup of the SQLite files and keys.

## Verification

Run `npm test` for pricing, receipts, payroll, role restrictions, approval, workspace isolation and concurrency. Run `node browserCheck.mjs` for the browser walkthrough, `node reviewCheck.mjs` for form, payroll and sharing checks, and `node offlineCheck.mjs` for responsive filters, offline replay, conflict recovery, role boundaries and backup restore. This uses installed Edge on Windows by default. Set `BROWSER_PATH` to a compatible Chromium executable on other systems. Run `node operationsCheck.mjs` for presets, payroll, stock movements, ledger, access and daily recovery. Run `node catalogCheck.mjs` for item management, responsive browsing and recovery. Run `node feedbackCheck.mjs` for slow saves, error messages, retries and offline notifications. The tests use in-memory databases. The browser test writes sample screenshots and PDFs to the ignored `tmp` directory.

## Development boundaries

This is a local, single-branch build with an owner-managed versioned snapshot and server checks on order entry, role boundaries and receipts. It does not provide an audited accounting ledger, separate delivery and invoice posting, credit notes and returns, geometric nesting, comprehensive attendance or multi-branch permissions. Review deployment security, backups, accounting policies and payroll rules before production use.

Use camelCase for custom identifiers and filenames where supported. Keep feature changes and verification together in Git.
