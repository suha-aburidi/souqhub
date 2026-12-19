-- SouqHub / Group 12 / Phase 2
-- Run against a *local development* MySQL instance only after reviewing privileges.
-- Keeps the course database shopdb and its eight tables unchanged.
-- Creates a separate database on the SAME MySQL instance, not a different server.
-- Requires CREATE DATABASE privilege; do not run on a shared course instance without approval.
CREATE DATABASE IF NOT EXISTS souqhub_auth
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

USE souqhub_auth;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer','merchant','admin') NOT NULL,
  status ENUM('active','disabled') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_names CHECK (CHAR_LENGTH(TRIM(first_name)) > 0 AND CHAR_LENGTH(TRIM(last_name)) > 0),
  UNIQUE KEY uq_user_role (id, role),
  UNIQUE KEY uq_auth_email (email)
) ENGINE=InnoDB;

-- A merchant may manage several explicitly authorized stores.
-- tenant_id and store_id reference shopdb.tenants/stores logically.
-- Do not create cross-db FKs: validate against shopdb on grant creation and each privileged request.
CREATE TABLE IF NOT EXISTS merchant_store_access (
  user_id BIGINT UNSIGNED NOT NULL,
  user_role ENUM('customer','merchant','admin') NOT NULL DEFAULT 'merchant',
  CONSTRAINT chk_merchant_role CHECK (user_role = 'merchant'),
  tenant_id INT UNSIGNED NOT NULL,
  store_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, store_id),
  KEY idx_merchant_store (tenant_id, store_id),
  CONSTRAINT fk_merchant_access_user FOREIGN KEY (user_id, user_role)
    REFERENCES users(id, role) ON DELETE CASCADE
) ENGINE=InnoDB;

-- A shopper has one global login but may correspond to a distinct shopdb.customers
-- record per store (the course customers table is tenant- and store-specific).
CREATE TABLE IF NOT EXISTS customer_store_links (
  user_id BIGINT UNSIGNED NOT NULL,
  user_role ENUM('customer','merchant','admin') NOT NULL DEFAULT 'customer',
  CONSTRAINT chk_customer_role CHECK (user_role = 'customer'),
  tenant_id INT UNSIGNED NOT NULL,
  store_id INT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, store_id),
  UNIQUE KEY uq_customer_link (customer_id),
  KEY idx_customer_scope (tenant_id, store_id),
  CONSTRAINT fk_customer_link_user FOREIGN KEY (user_id, user_role)
    REFERENCES users(id, role) ON DELETE CASCADE
) ENGINE=InnoDB;
