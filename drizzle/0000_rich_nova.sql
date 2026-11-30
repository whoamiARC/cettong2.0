CREATE TABLE `daily_plans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`plan_date` text NOT NULL,
	`question_target` integer DEFAULT 30 NOT NULL,
	`word_target` integer DEFAULT 20 NOT NULL,
	`question_done` integer DEFAULT 0 NOT NULL,
	`word_done` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_plans_user_date_uidx` ON `daily_plans` (`user_id`,`plan_date`);--> statement-breakpoint
CREATE TABLE `favorites` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `favorites_user_target_uidx` ON `favorites` (`user_id`,`target_type`,`target_id`);--> statement-breakpoint
CREATE INDEX `favorites_user_type_idx` ON `favorites` (`user_id`,`target_type`);--> statement-breakpoint
CREATE TABLE `materials` (
	`id` text PRIMARY KEY NOT NULL,
	`exam` text NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`year` integer,
	`format` text NOT NULL,
	`source_path` text NOT NULL,
	`r2_key` text,
	`preview_path` text,
	`size_bytes` integer DEFAULT 0 NOT NULL,
	`question_count` integer DEFAULT 0 NOT NULL,
	`access_level` text DEFAULT 'member' NOT NULL,
	`status` text DEFAULT 'indexed' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `materials_exam_category_idx` ON `materials` (`exam`,`category`);--> statement-breakpoint
CREATE INDEX `materials_status_idx` ON `materials` (`status`);--> statement-breakpoint
CREATE TABLE `memberships` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`source` text DEFAULT 'afdian' NOT NULL,
	`order_no` text NOT NULL,
	`plan_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`amount_fen` integer NOT NULL,
	`started_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memberships_order_no_unique` ON `memberships` (`order_no`);--> statement-breakpoint
CREATE INDEX `memberships_user_expiry_idx` ON `memberships` (`user_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `question_options` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`question_id` text NOT NULL,
	`label` text NOT NULL,
	`content` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `question_options_question_label_uidx` ON `question_options` (`question_id`,`label`);--> statement-breakpoint
CREATE TABLE `question_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`material_id` text,
	`title` text NOT NULL,
	`section` text NOT NULL,
	`exam` text NOT NULL,
	`year` integer,
	`paper_type` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `question_sets_exam_type_idx` ON `question_sets` (`exam`,`paper_type`,`year`);--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`set_id` text NOT NULL,
	`type` text DEFAULT 'single' NOT NULL,
	`stem` text NOT NULL,
	`answer` text NOT NULL,
	`explanation` text DEFAULT '' NOT NULL,
	`difficulty` integer DEFAULT 2 NOT NULL,
	`position` integer NOT NULL,
	`source_page` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`set_id`) REFERENCES `question_sets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `questions_set_position_uidx` ON `questions` (`set_id`,`position`);--> statement-breakpoint
CREATE INDEX `questions_set_idx` ON `questions` (`set_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expiry_idx` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `study_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`event_type` text NOT NULL,
	`amount` integer DEFAULT 1 NOT NULL,
	`event_date` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `study_events_user_date_idx` ON `study_events` (`user_id`,`event_date`);--> statement-breakpoint
CREATE TABLE `user_answers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`question_id` text NOT NULL,
	`answer` text NOT NULL,
	`is_correct` integer NOT NULL,
	`duration_seconds` integer DEFAULT 0 NOT NULL,
	`answered_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `user_answers_user_date_idx` ON `user_answers` (`user_id`,`answered_at`);--> statement-breakpoint
CREATE INDEX `user_answers_question_idx` ON `user_answers` (`question_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`afdian_user_id` text,
	`afdian_private_id` text,
	`display_name` text DEFAULT 'CET通同学' NOT NULL,
	`avatar_url` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_afdian_user_id_unique` ON `users` (`afdian_user_id`);--> statement-breakpoint
CREATE TABLE `vocabulary` (
	`id` text PRIMARY KEY NOT NULL,
	`exam` text NOT NULL,
	`word` text NOT NULL,
	`phonetic` text DEFAULT '' NOT NULL,
	`meaning` text NOT NULL,
	`example` text DEFAULT '' NOT NULL,
	`frequency` integer DEFAULT 0 NOT NULL,
	`source_material_id` text,
	FOREIGN KEY (`source_material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vocabulary_exam_word_uidx` ON `vocabulary` (`exam`,`word`);--> statement-breakpoint
CREATE TABLE `webhook_events` (
	`external_id` text PRIMARY KEY NOT NULL,
	`event_type` text NOT NULL,
	`payload` text NOT NULL,
	`processed_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `word_progress` (
	`user_id` text NOT NULL,
	`word_id` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`mastery` integer DEFAULT 0 NOT NULL,
	`review_count` integer DEFAULT 0 NOT NULL,
	`next_review_at` integer NOT NULL,
	`last_reviewed_at` integer,
	PRIMARY KEY(`user_id`, `word_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`word_id`) REFERENCES `vocabulary`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `word_progress_user_review_idx` ON `word_progress` (`user_id`,`next_review_at`);--> statement-breakpoint
CREATE TABLE `wrongbook` (
	`user_id` text NOT NULL,
	`question_id` text NOT NULL,
	`wrong_count` integer DEFAULT 1 NOT NULL,
	`correct_streak` integer DEFAULT 0 NOT NULL,
	`last_answer` text NOT NULL,
	`next_review_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `question_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `wrongbook_user_review_idx` ON `wrongbook` (`user_id`,`next_review_at`);