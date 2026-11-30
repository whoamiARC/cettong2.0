CREATE TABLE `active_learners` (
	`visitor_id` text PRIMARY KEY NOT NULL,
	`last_seen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `active_learners_seen_idx` ON `active_learners` (`last_seen_at`);
