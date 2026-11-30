ALTER TABLE wall_messages ADD COLUMN admin_hidden INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE wall_reports ADD COLUMN reviewed INTEGER NOT NULL DEFAULT 0;
