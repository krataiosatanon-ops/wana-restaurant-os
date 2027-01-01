# Workflow schema components

These are the reviewed components of applied migration `20270101152030_table_bills_discounts_and_financial_closure`.

1. `table_bills_discounts.sql`: discount metadata, private idempotency ledger, scoped bill edits and discounts, owner store creation.
2. `table_bill_settlement.sql`: independent financial closure, revision-aware payment board, atomic mixed/zero-net table settlement.

The exact applied migration is in `../migrations/20270101152030_table_bills_discounts_and_financial_closure.sql`. Do not reapply these components to the migrated database. They remain to reproduce the pre-deployment rollback test in `../../tests/README.md`.

