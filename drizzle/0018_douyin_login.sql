CREATE TABLE `douyin_identities` (
	`app_id` text NOT NULL,
	`openid_hash` text NOT NULL,
	`user_id` text NOT NULL,
	`privacy_version` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`app_id`, `openid_hash`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `douyin_identities_user_uidx` ON `douyin_identities` (`user_id`);