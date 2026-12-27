# WorkshopFlow review

This review uses the local 33-page draft v1.0 and the original workshop HTML. The working app continues to bill each order on creation. Quotation approval and order creation remain a single action. All prices, tests and examples here use PKR.

## Daily workflow

- **Customer documents** — Open a customer invoice or an order, choose WhatsApp, then select Invoice or Order. Verify the contact and text. For a local number, enter the international number with its country code. A walk-in can use a one-time number. The app checks format and matches the saved digits. It cannot check WhatsApp registration or ownership. Change a wrong saved phone on the contact before retrying.
- **Manual handoff** — Open WhatsApp draft passes the number and visible text to WhatsApp through a URL. On a shared device, consider browser history. WhatsApp still requires the user to send. Use Print / Save PDF for the selected document, inspect its contents, and attach the file manually. Copy text works as a fallback. There is no delivery tracking. No external messaging provider is configured.
- **Catalog** — Manage category, product type and service type labels under Catalog or create one inline in an item. These labels describe items within Product, Material and Service. Prices, supported units and inventory effects follow the base item and billing mode. Enter a standard service rate and optionally its expected machine and service details. Operators can adjust job details in the cart. Archive to stop new selection without changing a historical line.
- **Quotations** — Pending quotes can be shared, revised, rejected or converted. Expired quotes must be revised to a valid date. Superseded and rejected copies stay under History. Converted quotes stay under Approved.
- **Team** — Select an employee name to print a statement. Confirm paid advances in Payroll. While posting salary, enter only the advance to apply to this period. The unrecovered balance limits the deduction. Posting records expense and applies the selected recovery once. Record each actual transfer separately, confirm it, then print or share the individual receipt. A payslip also includes the aggregate figures. A payment receipt contains only that transfer.
- **Access** — Admin manages stock, prices, receipts, payroll and employee access. Staff can look up customer contact details, submit orders and view their own orders. Catalog costs and job costs are excluded from staff responses. Staff cannot manage logins or record a payment. Test logins exist only inside disposable test databases.

## Acceptance review

| Spec scenario | Evidence and limits |
| --- | --- |
| A1 | Separate owner sessions, stale edits, staff access and revocation tested. Attachment permissions await file storage. |
| A2 | Mixed sale, change, fractional use and anonymous full-sheet sale tested. |
| A3 | Later pickup needs a saved contact. Partial payments and statement totals tested. |
| A4 | Conversion is single-use. Revised, rejected and expired quotes do not enter sales. Independent acceptance and conversion steps are outside the existing flow. |
| A5 | Customer material consumes no workshop stock. Custody records, returned remnants and physical offcut matching remain open. |
| A6 | Partial receipts work. Partial production, delivery quantities and separately posted invoices remain open. |
| A7 | Two requests for the last item result in one committed sale and a version conflict. |
| A8 | Unpaid cancellation releases committed stock. Partial returns, credit notes, refunds and disposition rules remain open. |
| A9 | A 40,000 base plus 2,000 bonus less 5,000 advance gives 37,000 payable. Two payments of 12,000 and 25,000 clear it. Payroll expense stays 42,000. Salary uses the employee rate at posting. Historical effective-date schedules and attendance rules remain open. |
| A10 | Date-based receivables, later payments, expense voids, payment reports and payroll expense tested. Legacy opening balances have no date. |
| A11 | An unchanged retry of the latest write reuses the saved result. If another write intervenes, reload and reconcile the records before trying again. |
| A12 | Archived items retain invoice history. New invoices preserve customer name and phone at posting. Older documents without snapshots use the current linked contact. |

## Checks and open decisions

Run `npm test`, `node browserCheck.mjs` and `node reviewCheck.mjs`. Both browser scripts use a local server and in-memory SQLite. The review script intercepts window opening and blocks external requests. It checks the order dialog at widths 320, 390, 768 and 1366 pixels, including reduced motion. Generated screenshots and sample PDFs stay in the ignored tmp directory.

Confirm D04–D10 and D13 before expanding branch permissions, setup and minimum pricing, tax, offcut ownership, salary cycles, historical pay rates, cash accounts, refunds and approval limits. The draft also covers bulk catalog import, shift attendance, supplier payables, attachment revision management and more granular workflow approvals. These remain outside the implemented local workflow.
