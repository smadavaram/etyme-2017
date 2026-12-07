-- Every firm somebody runs has its site on its record (decision 174).
-- Fills only an empty siteLiveAt, for a firm that was claimed or where
-- somebody holds a seat with a role. A counterparty another firm wrote
-- down is left alone. Safe to run any number of times: a second run
-- finds nothing. Going public still waits for the Website switch (121, 123).
UPDATE "Company" c SET "siteLiveAt" = NOW()
WHERE c."siteLiveAt" IS NULL
  AND (
    c."claimedAt" IS NOT NULL
    OR EXISTS (SELECT 1 FROM "Context" x WHERE x."companyId" = c."id" AND x."roleId" IS NOT NULL)
  );
