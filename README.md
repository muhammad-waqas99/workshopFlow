# workshopFlow

A local development build for CNC, laser and wood cutting workshops. Owners can open a blank workspace or explore generated sample data. Each demo session has a separate workspace.

## Run locally

Use Node.js 24 and npm. Run `npm ci`, then `npm start`. Open http://127.0.0.1:3000. The server listens on loopback. Set `PORT` to change the port and `DB_FILE` to choose a local database file. SQLite defaults to `workshopFlow.db` in this directory. Keep database files out of source control.

## First workflow

1. Create a workshop. Add products, materials and services in Catalog. Record the chosen unit and starting quantity.
2. Open Counter sale for an immediate sale or create a new order for later pickup. Choose an item and add each line before posting. For credit or pickup, select a customer with a phone number.
3. Assign a job in Production. Open the order to receive payment or print the receipt.
4. Filter Reports by date and download a CSV or print to PDF. Sales use the order date. Collections use the payment date.

## Verification

Run `npm test` for calculations, account boundaries and concurrency. Run `node browserCheck.mjs` for a browser walkthrough. This uses Edge on Windows by default. Set `BROWSER_PATH` to a compatible Chromium executable on other systems. Both checks use in-memory databases.

## Development boundaries

This is a single-branch owner preview. The Team page records employees. Employee logins, branch permissions, partial fulfilment, refunds, separate invoice posting, detailed material custody, attendance and full accounting are pending. Active orders reduce available stock immediately. Reports treat orders as sales. Amounts use PKR.

The local API stores one versioned JSON snapshot per owner and accepts edits from the owner's browser. Production use requires server-side transaction validation, role enforcement, backup and restore, and deployment hardening. Demo workspaces are stored in the local database. Use sample data for evaluation.

Use camelCase for custom identifiers and filenames where supported. Keep each feature in a separate Git commit with its verification.
