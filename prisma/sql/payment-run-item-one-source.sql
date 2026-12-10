-- Decision 205 item 2: a payment-run line pays exactly one thing, either a
-- typed-in invoice receipt (vendorBillId) or a bill sent through Etyme
-- (invoiceId). Idempotent: safe on every build.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'PaymentRunItem_exactly_one_source'
  ) THEN
    ALTER TABLE "PaymentRunItem"
      ADD CONSTRAINT "PaymentRunItem_exactly_one_source"
      CHECK ((("vendorBillId" IS NULL)::int + ("invoiceId" IS NULL)::int) = 1);
  END IF;
END $$;
