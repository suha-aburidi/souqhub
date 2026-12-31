USE souqhub_replication_lab;

START TRANSACTION;

UPDATE products
SET stock = 7
WHERE id = 1;

DELETE FROM products
WHERE id = 2;

INSERT INTO products VALUES
    (4, 'USB Cable', 30, 10.00);

COMMIT;