CREATE DATABASE souqhub_disposable_test;
USE souqhub_disposable_test;
CREATE TABLE stores(id INT UNSIGNED PRIMARY KEY,tenant_id INT UNSIGNED NOT NULL, name VARCHAR(120) NOT NULL, slug VARCHAR(120) UNIQUE NOT NULL,currency CHAR(3) DEFAULT 'USD',created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
INSERT INTO stores(id,tenant_id,name,slug) VALUES(1,1,'A','a'),(181,1,'B','b'),(2,2,'C','c');
CREATE TABLE products (
id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, tenant_id INT UNSIGNED NOT NULL,
store_id INT UNSIGNED NOT NULL, sku VARCHAR(40) NOT NULL,title VARCHAR(200) NOT NULL,
category VARCHAR(60) NOT NULL,price DECIMAL(10,2) NOT NULL,stock_qty INT NOT NULL DEFAULT 0,
is_active TINYINT(1) NOT NULL DEFAULT 1,created_at DATETIME NOT NULL,
UNIQUE KEY uq_products_store_sku(store_id,sku),FOREIGN KEY(store_id) REFERENCES stores(id));

CREATE TABLE customers(id BIGINT PRIMARY KEY, tenant_id INT, store_id INT, first_name VARCHAR(60),last_name VARCHAR(60));
CREATE TABLE orders(
  id BIGINT UNSIGNED PRIMARY KEY, tenant_id INT, store_id INT, customer_id BIGINT,
  order_number VARCHAR(24), status VARCHAR(20),channel VARCHAR(10) DEFAULT 'web',
  currency CHAR(3) DEFAULT 'USD',subtotal DECIMAL(12,2),shipping_fee DECIMAL(10,2) DEFAULT 0,
  discount DECIMAL(10,2) DEFAULT 0,total DECIMAL(12,2),item_count INT DEFAULT 1,
  shipping_city VARCHAR(80) DEFAULT 'Nablus', shipping_country CHAR(2) DEFAULT 'PS',
  created_at DATETIME, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE order_items(id BIGINT PRIMARY KEY,tenant_id INT, order_id BIGINT, product_id BIGINT,
  quantity INT,unit_price DECIMAL(10,2),line_total DECIMAL(12,2));
INSERT INTO stores(id,tenant_id,name,slug) VALUES(7,1,'Test orders','test-orders');
INSERT INTO customers VALUES (1,1,7,'Maya','Test'),(2,2,2,'Other','Customer');
INSERT INTO products(id,tenant_id,store_id,sku,title,category,price,created_at) VALUES
(900,1,7,'MUG','Mug','Kitchen',15,NOW()),(901,2,2,'OTHER','Other','Kitchen',60,NOW());
INSERT INTO orders(id,tenant_id,store_id,customer_id,order_number,status,currency,subtotal,total,created_at) VALUES
(10,1,7,1,'OC10','paid','USD',21.50,21.50,'2026-12-01 23:59:59'),
(11,1,7,1,'OC11','refunded','USD',8,8,'2026-12-02'),
(12,1,7,1,'OC12','pending','USD',21,21,'2026-12-02'),
(13,1,7,1,'OC13','delivered','ILS',30,30,'2026-12-03'),
(14,2,2,2,'OC14','paid','USD',60,60,'2026-12-04'),
(15,1,1,1,'OC15','paid','USD',90,90,'2026-12-05');
INSERT INTO order_items VALUES(1,1,10,900,2,10.75,21.50),(2,2,10,901,1,60,60),(3,2,14,901,1,60,60);
