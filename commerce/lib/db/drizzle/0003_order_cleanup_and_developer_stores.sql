-- ============================================================================
-- Migration: 0003_order_cleanup_and_developer_stores.sql
-- Purpose:   Allow seller/admin hard deletion of orders that have ledger entries
--            by changing financial_ledger_entries.order_id FK to ON DELETE SET NULL
--            and allowing audited cleanup mutations under local GUC
--            `looma.allow_order_cleanup = 'on'`. Tracks one-time cleanup migrations.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS "commerce_migrations" (
  "id" text PRIMARY KEY,
  "applied_at" timestamp NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'financial_ledger_entries_order_id_fkey'
      AND connamespace = current_schema()::regnamespace
  ) THEN
    ALTER TABLE "financial_ledger_entries" DROP CONSTRAINT "financial_ledger_entries_order_id_fkey";
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = current_schema() AND table_name = 'financial_ledger_entries'
  ) THEN
    ALTER TABLE "financial_ledger_entries"
      ADD CONSTRAINT "financial_ledger_entries_order_id_fkey"
      FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE SET NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION prevent_financial_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF current_setting('looma.allow_order_cleanup', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'financial_ledger_entries is immutable; insert a REVERSAL or ADJUSTMENT entry instead.';
END;
$$ LANGUAGE plpgsql;

COMMIT;
