# WANA verification — 1 January 2027 workflow release

## Scope

This release separates store, production station, category, and product settings; removes the visible kitchen screen while preserving routing and tickets; edits unpaid items in the existing bill; supports bill-wide baht/percentage discounts; and closes a fully paid bill independently of kitchen progress.

Existing paid bills remain available for receipt reprinting. Cashier history includes bills completed today (Asia/Bangkok), plus legacy fully paid bills still open. Older sales remain available through reports.

## Local application checks

Run `npm ci --prefix tests`, followed by `npm test --prefix tests`.

The pinned JSDOM dependency and lockfile make the default suite reproducible. Actual application scripts run with synthetic authenticated request adapters; the tests create no real sales or print jobs.

| Suite | Passed |
| --- | ---: |
| Category hierarchy and POS | 14 |
| Workflow tabs, store creation, permissions and draft retention | 7 |
| Existing-bill edits, appends, retries and reprinting | 20 |
| Cash tender, transfer and split payments | 9 |
| Bill discounts, zero totals, revisions and completed history | 17 |
| Receipt/PromptPay/print preview regression | 15 |
| Combined discounted receipts, access changes and targeted tickets | 6 |
| Menu images and upload workflow | 10 |
| **Behavioral total** | **98** |

Print-connection smoke checks also passed. JavaScript syntax checks passed for all 33 application/test JavaScript files checked at release time. `git diff --check` passed.

## Actual database checks

`bill-workflow-rollback.sql` passed **69/69 checks** on the connected Supabase project. It temporarily applied the proposed schema inside one transaction, ran fixtures under authenticated and anonymous database roles, and ended in `ROLLBACK`.

Coverage includes:

- Fixed/percentage discounts, exact satang allocation, limits and precision.
- Quantity changes, cancelling the last line, appending options/notes to the same bill, archived-menu rejection and current-price verification.
- Manager cancellation rules, cashier increases, owner store creation and cross-store isolation.
- Duplicate/changed requests, response-loss retries, concurrent revisions, partial/pending payments.
- Exact cash/transfer payment closing financially without changing production status.
- Zero-net, mixed and all-zero table plans, selected/full-table scope, and no partial writes on failure.
- Completed-bill history with payment/edit/discount actions disabled.
- Public RPC access and private request-ledger restrictions.

Fixture orders use explicit negative identity values with `OVERRIDING SYSTEM VALUE`; the production order-number sequence is not consumed. Separate reads confirmed that fixture stores/orders and the proposed schema were absent after rollback.

On an already migrated database, run the test file unchanged. Before migration, replace only `-- __WANA_PENDING_SCHEMA__` with the two files in `supabase/changes`, in the order stated in the test header. Preserve `BEGIN` and `ROLLBACK`. Use only an administrative connection authorized for this verification.

## Applied schema

The project recorded migration `20270101152030_table_bills_discounts_and_financial_closure`. Its exact SQL is committed under `supabase/migrations`. Component review sources remain under `supabase/changes`; do not apply them again to the migrated database.

After application, all new RPCs were present. Existing store/order/order-line/payment/audit counts and the confirmed payment total matched the pre-migration snapshot. The new request ledger was empty.

The security-advisor comparison introduced no new warning/error severity finding. The private ledger intentionally has RLS, no client policies, and no direct client table privileges; permission-checked functions provide access.

## Browser and physical verification limits

`browser-smoke.cjs` is prepared for Chromium at 834 × 1194 and 1194 × 834, checking native dialogs, navigation, overflow, discounts and same-bill appends with synthetic requests.

Execution here was **blocked before browser launch**: `/usr/bin/chromium` had no underlying browser binary. No browser-layout pass or screenshot is claimed. With Playwright and a browser installed, run the script with `WANA_PLAYWRIGHT_PATH` and `WANA_CHROMIUM_PATH` pointing to those installations. `WANA_INSPECTION_DIR` controls screenshots/results.

JSDOM/database checks do not establish Safari behavior on the shop iPad or physical printer output. This release did not send real kitchen tickets, receive money, or alter existing live sales as a test.

