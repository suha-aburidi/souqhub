-- Synthetic data, only for the private instance created by run.py.
CREATE DATABASE cc8;
CREATE TABLE cc8.stock (
  product_id INT PRIMARY KEY,
  units INT NOT NULL CHECK (units >= 0)
) ENGINE=InnoDB;
CREATE TABLE cc8.orders (
  id INT PRIMARY KEY,
  customer_id INT NOT NULL,
  total_cents INT NOT NULL CHECK (total_cents > 0)
) ENGINE=InnoDB;
CREATE TABLE cc8.items (
  order_id INT PRIMARY KEY,
  product_id INT NOT NULL,
  qty INT NOT NULL CHECK (qty > 0),
  FOREIGN KEY (order_id) REFERENCES cc8.orders(id),
  FOREIGN KEY (product_id) REFERENCES cc8.stock(product_id)
) ENGINE=InnoDB;
CREATE TABLE cc8.receipts (
  customer_id INT NOT NULL,
  request_key VARBINARY(32) NOT NULL,
  payload VARBINARY(32) NOT NULL,
  order_id INT NOT NULL,
  PRIMARY KEY (customer_id, request_key),
  FOREIGN KEY (order_id) REFERENCES cc8.orders(id)
) ENGINE=InnoDB;
INSERT INTO cc8.stock VALUES (1,10),(2,10);
