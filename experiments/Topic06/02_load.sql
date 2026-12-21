USE t06_bana;
LOAD DATA LOCAL INFILE 'orders.tsv' INTO TABLE orders_plain
  FIELDS TERMINATED BY '\t' LINES TERMINATED BY '\n'
  (id, tenant_id, store_id, created_at, status, currency, total);
SHOW COUNT(*) WARNINGS;
INSERT INTO orders_monthly SELECT * FROM orders_plain ORDER BY id,created_at;
ANALYZE TABLE orders_plain,orders_monthly;
