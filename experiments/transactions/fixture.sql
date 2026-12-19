-- Synthetic InnoDB data only. Loaded by run.py after verifying the private server.
CREATE DATABASE tx7;
CREATE DATABASE identity7;
CREATE TABLE identity7.customers (
  customer_id INT PRIMARY KEY,
  store_id INT NOT NULL,
  UNIQUE (customer_id, store_id)
) ENGINE=InnoDB;
CREATE TABLE tx7.stock (
  product_id INT PRIMARY KEY,
  store_id INT NOT NULL,
  units INT NOT NULL CHECK (units >= 0),
  cents INT NOT NULL CHECK (cents > 0),
  UNIQUE (product_id, store_id)
) ENGINE=InnoDB;
CREATE TABLE tx7.purchases (
  id INT PRIMARY KEY,
  customer_id INT NOT NULL,
  store_id INT NOT NULL,
  product_id INT NOT NULL,
  qty INT NOT NULL CHECK (qty > 0),
  total INT NOT NULL CHECK (total > 0),
  FOREIGN KEY (customer_id,store_id) REFERENCES identity7.customers(customer_id,store_id),
  FOREIGN KEY (product_id,store_id) REFERENCES tx7.stock(product_id,store_id)
) ENGINE=InnoDB;
INSERT INTO tx7.stock VALUES (1,10,10,125);
CREATE TABLE tx7.probe (id INT PRIMARY KEY, units INT NOT NULL) ENGINE=InnoDB;
INSERT INTO tx7.probe VALUES (10,10),(30,30);
