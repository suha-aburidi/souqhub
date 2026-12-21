CREATE DATABASE shard_lab;
USE shard_lab;
CREATE TABLE orders_plain (
 id BIGINT UNSIGNED NOT NULL,
 tenant_id INT UNSIGNED NOT NULL,
 store_id INT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL,
 status VARCHAR(16) NOT NULL,
 currency CHAR(3) NOT NULL,
 total DECIMAL(12,2) NOT NULL,
 PRIMARY KEY (id,created_at),
 KEY idx_store (store_id)
) ENGINE=InnoDB;
LOAD DATA LOCAL INFILE 'subset.tsv' INTO TABLE orders_plain
FIELDS TERMINATED BY '\t' LINES TERMINATED BY '\n';
SHOW COUNT(*) WARNINGS;
ANALYZE TABLE orders_plain;
