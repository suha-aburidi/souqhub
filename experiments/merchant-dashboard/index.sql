-- Optional performance experiment. Install once on an isolated copy after checking SHOW INDEX.
-- Index creation consumes space and can block writes. Never run on the shared course instance.
CREATE INDEX ix_merchant_day ON shopdb.orders
  (tenant_id, store_id, currency, (DATE(created_at)), status, total, created_at);
