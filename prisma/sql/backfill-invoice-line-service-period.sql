-- Record 198 / 205 item 3: give every hours line written before the split
-- the service period of its timesheet. Re-runnable: only fills empty rows.
-- Run on a local or staging copy by hand; never from a session on production.
UPDATE "InvoiceLine" l
   SET "servicePeriodStart" = t."periodStart"::date,
       "servicePeriodEnd"   = t."periodEnd"::date
  FROM "Timesheet" t
 WHERE l."timesheetId" = t.id
   AND l."servicePeriodStart" IS NULL;
