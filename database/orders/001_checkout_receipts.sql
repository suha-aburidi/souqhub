-- Apply once as the local administrator, outside any checkout transaction.
CREATE TABLE souqhub_auth.checkout_receipts (
  user_id BIGINT UNSIGNED NOT NULL,
  request_key VARBINARY(80) NOT NULL,
  request_digest BINARY(32) NOT NULL,
  order_ids JSON NOT NULL,
  PRIMARY KEY (user_id, request_key),
  FOREIGN KEY (user_id) REFERENCES souqhub_auth.users(id) ON DELETE CASCADE,
  CHECK (JSON_TYPE(order_ids) = 'ARRAY' AND JSON_LENGTH(order_ids) BETWEEN 1 AND 100)
) ENGINE=InnoDB;
