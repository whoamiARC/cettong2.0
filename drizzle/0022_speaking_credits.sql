CREATE TABLE speaking_credit_balances (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  remaining INTEGER NOT NULL CHECK (remaining >= 0)
);
--> statement-breakpoint
CREATE TABLE speaking_checkouts (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  sku_id TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE speaking_credit_orders (
  order_no TEXT PRIMARY KEY NOT NULL,
  checkout_id TEXT NOT NULL REFERENCES speaking_checkouts(id) ON DELETE CASCADE,
  credits INTEGER NOT NULL CHECK (credits > 0),
  paid_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX speaking_checkouts_user_idx ON speaking_checkouts(user_id);
--> statement-breakpoint
CREATE INDEX speaking_credit_orders_checkout_idx ON speaking_credit_orders(checkout_id);
--> statement-breakpoint
CREATE TRIGGER speaking_credit_order_grant
AFTER INSERT ON speaking_credit_orders
BEGIN
  INSERT INTO speaking_credit_balances (user_id, remaining)
  VALUES ((SELECT user_id FROM speaking_checkouts WHERE id = NEW.checkout_id), NEW.credits + 3)
  ON CONFLICT(user_id) DO UPDATE SET remaining = remaining + NEW.credits;
END;
