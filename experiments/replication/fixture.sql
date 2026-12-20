CREATE DATABASE souqhub_replication_lab;

USE souqhub_replication_lab;

CREATE TABLE products (
    id INT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    stock INT NOT NULL,
    price DECIMAL(10,2) NOT NULL
) ENGINE=InnoDB;

INSERT INTO products VALUES
    (1, 'Laptop', 10, 500.00),
    (2, 'Mouse', 20, 25.00),
    (3, 'Keyboard', 15, 40.00);