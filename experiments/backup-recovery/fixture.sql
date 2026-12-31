CREATE DATABASE souqhub_backup_lab;

USE souqhub_backup_lab;

CREATE TABLE products (
    id INT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    stock INT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE orders (
    id INT PRIMARY KEY,
    status VARCHAR(30) NOT NULL,
    total DECIMAL(10,2) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE order_items (
    id INT PRIMARY KEY,
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB;

INSERT INTO products VALUES
    (1, 'Wireless Mouse', 25.00, 10),
    (2, 'Keyboard', 40.00, 15),
    (3, 'USB Cable', 15.00, 20);

INSERT INTO orders VALUES
    (1, 'completed', 65.00),
    (2, 'pending', 30.00),
    (3, 'completed', 50.00);

INSERT INTO order_items VALUES
    (1, 1, 1, 1, 25.00),
    (2, 1, 2, 1, 40.00),
    (3, 2, 3, 2, 15.00),
    (4, 3, 1, 2, 25.00);