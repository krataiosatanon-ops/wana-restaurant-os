# Incremental database migrations

These files mirror the migrations already applied to the connected WANA Supabase project through its migration API. Their version numbers are the actual versions returned by that project.

The earlier core schema and authorization migrations currently remain in the project's Supabase migration history. This directory is not a complete fresh-database bootstrap. Retrieve the earlier migration history before attempting a clean rebuild or reset.

Apply each migration once in a transaction. Both migrations include preservation checks; they do not delete historical orders or payments.

