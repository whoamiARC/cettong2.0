CREATE TABLE `daily_plan_items` (
	`plan_id` integer NOT NULL,
	`section_type` text NOT NULL,
	`target` integer DEFAULT 0 NOT NULL,
	`done` integer DEFAULT 0 NOT NULL,
	`correct` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`plan_id`, `section_type`),
	FOREIGN KEY (`plan_id`) REFERENCES `daily_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `ingestion_jobs` (
	`material_id` text PRIMARY KEY NOT NULL,
	`role` text DEFAULT 'reference' NOT NULL,
	`extraction_method` text DEFAULT 'none' NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`page_count` integer DEFAULT 0 NOT NULL,
	`extracted_page_count` integer DEFAULT 0 NOT NULL,
	`question_count` integer DEFAULT 0 NOT NULL,
	`artifact_key` text,
	`error_message` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ingestion_jobs_status_idx` ON `ingestion_jobs` (`status`,`role`);--> statement-breakpoint
CREATE TABLE `papers` (
	`id` text PRIMARY KEY NOT NULL,
	`material_id` text,
	`answer_material_id` text,
	`exam` text NOT NULL,
	`year` integer NOT NULL,
	`month` integer,
	`set_number` integer DEFAULT 1 NOT NULL,
	`title` text NOT NULL,
	`paper_type` text NOT NULL,
	`question_count` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'extracting' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`answer_material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `papers_exam_year_month_set_uidx` ON `papers` (`exam`,`year`,`month`,`set_number`,`paper_type`);--> statement-breakpoint
CREATE INDEX `papers_exam_status_idx` ON `papers` (`exam`,`status`,`year`);--> statement-breakpoint
CREATE TABLE `user_study_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`exam` text DEFAULT 'CET-4' NOT NULL,
	`question_target` integer DEFAULT 30 NOT NULL,
	`word_target` integer DEFAULT 20 NOT NULL,
	`distribution_json` text DEFAULT '{"listening":5,"cloze":5,"matching":5,"reading":10,"translation":2,"writing":3}' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
DROP INDEX `question_sets_exam_type_idx`;--> statement-breakpoint
ALTER TABLE `question_sets` ADD `paper_id` text REFERENCES papers(id);--> statement-breakpoint
ALTER TABLE `question_sets` ADD `section_type` text DEFAULT 'listening' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_sets` ADD `directions` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_sets` ADD `passage_text` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_sets` ADD `word_bank_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_sets` ADD `audio_material_id` text REFERENCES materials(id);--> statement-breakpoint
ALTER TABLE `question_sets` ADD `position` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX `question_sets_exam_section_idx` ON `question_sets` (`exam`,`section_type`,`year`);--> statement-breakpoint
CREATE INDEX `question_sets_paper_position_idx` ON `question_sets` (`paper_id`,`position`);--> statement-breakpoint
ALTER TABLE `questions` ADD `answer_mode` text DEFAULT 'choice' NOT NULL;--> statement-breakpoint
ALTER TABLE `questions` ADD `max_score` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
PRAGMA optimize;
