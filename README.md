# WANA Restaurant OS — MVP 0.5

Single-file Thai POS prototype for Wana Cafe & Farm. Open `index.html` in a browser, or serve it using a static web server. Existing `wana-demo-v1` orders are retained.

## Delivery workflow

1. Open **ตั้งค่า**, enable delivery, choose weekdays and add delivery windows. Save.
2. Open **POS**, choose **จัดส่ง**, enter customer, Thai phone number, address and today's delivery window.
3. Submit to the kitchen, or choose prepayment first. A prepaid held order requires **ส่งเข้าครัว** after payment.
4. Food, pizza and drinks route to their existing stations. Order notes and fulfillment details appear on kitchen/payment cards.
5. In **จัดส่ง**, start delivery once payment is recorded and all food is ready. Then confirm delivery completion.

Delivery uses Asia/Bangkok time and accepts same-day advance orders until each window's end (exclusive). Overlapping, invalid and overnight windows are rejected. Existing orders can continue after delivery is disabled. Delivery and pickup orders do not occupy dine-in tables.

## Limits

All orders and settings remain in browser localStorage on one device. Clearing browser data loses them. There is no staff authentication, shared database, LINE OA/LIFF integration, driver integration or verified payment gateway. Cash and PromptPay actions record simulated payments. Delivery fees, future-day booking, capacity limits, refunds and cash-on-delivery are not implemented. Product prices are the existing sample data. Avoid real customer data in the public prototype.

## Validation

Run `node logic.test.cjs` with Node.js 18+. Tests cover Bangkok cutoffs/weekdays, settings validation, prepayment and kitchen release, routing, delivery transitions, escaped customer input, storage-write rollback and legacy orders. These tests use a lightweight DOM stub; they do not validate visual layout or iPad Safari. Version 0.4 local Chromium checks were unavailable; version 0.5 was subsequently checked through the cloud browser.

## Version 0.5

Adds a responsive green POS layout, isolated demo data (`?demo=1`), a cash payment dialog with change calculation, transfer review checkbox, and staff-name recording in reports. Staff names are free text, not authenticated identities. Payment confirmation is still simulated; no actual QR is generated until payment account integration is implemented. Browser QA verified the cash dialog, 200-baht bill / 500-baht tender / 300-baht change, and staff-name reporting. Physical iPad/Safari testing remains pending.
