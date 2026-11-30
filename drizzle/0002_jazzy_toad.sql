CREATE TABLE `reminder_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`hour_minute` text DEFAULT '20:30' NOT NULL,
	`timezone` text DEFAULT 'Asia/Shanghai' NOT NULL,
	`channel` text DEFAULT 'browser' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
