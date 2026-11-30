CREATE TABLE `username_credentials` (
	`user_id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`username_normalized` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `username_credentials_normalized_uidx` ON `username_credentials` (`username_normalized`);--> statement-breakpoint
CREATE TABLE `wechat_auth_challenges` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`openid_hash` text NOT NULL,
	`user_id` text,
	`purpose` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `wechat_auth_challenges_openid_idx` ON `wechat_auth_challenges` (`openid_hash`,`purpose`,`expires_at`);--> statement-breakpoint
CREATE INDEX `wechat_auth_challenges_expiry_idx` ON `wechat_auth_challenges` (`expires_at`);