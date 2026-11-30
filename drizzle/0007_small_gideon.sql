CREATE TABLE `account_credentials` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email_normalized` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_credentials_email_normalized_unique` ON `account_credentials` (`email_normalized`);--> statement-breakpoint
ALTER TABLE `daily_plans` ADD `word_known` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `daily_plans` ADD `word_again` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `daily_plans` ADD `word_session_finished` integer DEFAULT false NOT NULL;