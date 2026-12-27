# WANA verification for the 27 December 2026 release

## Local DOM checks

From this directory, install the pinned development dependency with `npm install`, then run `npm test`.

The 46 synthetic checks run the actual application scripts in JSDOM:
- Category hierarchy, filtering, sorting, category edits, preserved menu photos, item station override, and permission guards: 14.
- Saved-station kitchen/customer print previews, totals, literal text rendering, permission/session boundaries, cancelled orders, explicit print invocation, and amount-specific PromptPay receipt QR codes: 15.
- Cash tender/change, split allocations, reference rules, empty rows, invalidation, payment retries, and receipt access: 9.
- Generated menu photo URL validation, atlas coordinates, POS/menu/editor rendering, preserved images, removal, and replacement with an uploaded shop photo: 8.

Requests are mocked; the suites create no live orders, payments, uploaded photos, or print jobs. JSDOM does not verify iPad layout, camera/file selection, Safari's native print dialog, or physical printer output.

## Database verification

`payment-rollback.sql` contains 14 payment checks using temporary synthetic store data inside one explicit transaction ending in ROLLBACK. It requires administrative test access and an existing owner. The fixture uses negative explicit order numbers and does not advance the order-number identity sequence.

The release also passed 8 rollback-only database checks for two-level category structure, sibling names, reparenting restrictions, and same-store item station constraints. Migration assertions verified that existing menu fields, existing category routing, and old payment columns were unchanged. The live menu count remained 100 and no rollback test stores remained.

## Remaining physical checks

- Inspect the category and cash dialog layouts on the shop iPad.
- Test an actual supplied product photo using the existing upload controls.
- Print a kitchen ticket and a customer slip on the shop's Easy Print ES-8803WA-V.2 and inspect Thai text, amounts, paper width, and cut behavior.
- Browser print preview does not provide printer-delivery confirmation. Automatic ESC/POS routing and hardware status require a verified compatible connection.

