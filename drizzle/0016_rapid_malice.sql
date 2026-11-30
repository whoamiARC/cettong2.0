CREATE TABLE `wechat_auth_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`openid_hash` text NOT NULL,
	`code_hash` text NOT NULL,
	`purpose` text NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wechat_auth_codes_hash_uidx` ON `wechat_auth_codes` (`code_hash`);--> statement-breakpoint
CREATE INDEX `wechat_auth_codes_openid_purpose_idx` ON `wechat_auth_codes` (`openid_hash`,`purpose`,`expires_at`);--> statement-breakpoint
CREATE TABLE `wechat_followers` (
	`openid_hash` text PRIMARY KEY NOT NULL,
	`subscribed` integer DEFAULT true NOT NULL,
	`followed_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `wechat_identities` (
	`user_id` text PRIMARY KEY NOT NULL,
	`openid_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wechat_identities_openid_uidx` ON `wechat_identities` (`openid_hash`);
