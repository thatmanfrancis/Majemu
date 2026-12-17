CREATE SEQUENCE "InvoiceDocumentNumber_seq";

-- Preserve any older manually chosen numbers that use the new numbering format.
SELECT setval('"InvoiceDocumentNumber_seq"', GREATEST(COALESCE(MAX(suffix), 0), 1), COUNT(suffix) > 0)
FROM (
  SELECT substring("number" from '^MJM-(?:INV|QUO)-([0-9]{1,18})$')::bigint AS suffix
  FROM "Invoice"
) existing_numbers;
