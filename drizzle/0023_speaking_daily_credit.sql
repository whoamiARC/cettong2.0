ALTER TABLE speaking_credit_balances ADD COLUMN last_free_date TEXT;
--> statement-breakpoint
DROP TRIGGER speaking_credit_order_grant;
--> statement-breakpoint
CREATE TRIGGER speaking_credit_order_grant
AFTER INSERT ON speaking_credit_orders
BEGIN
  INSERT INTO speaking_credit_balances (user_id, remaining)
  VALUES ((SELECT user_id FROM speaking_checkouts WHERE id = NEW.checkout_id), NEW.credits)
  ON CONFLICT(user_id) DO UPDATE SET remaining = remaining + NEW.credits;
END;
