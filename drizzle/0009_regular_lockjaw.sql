CREATE TABLE `analytics_seen` (
	`user_id` text NOT NULL,
	`deck_id` text NOT NULL,
	`seen_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `deck_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`deck_id`) REFERENCES `deck`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `download_event` (
	`id` text PRIMARY KEY NOT NULL,
	`visit_id` text,
	`deck_id` text NOT NULL,
	`version_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`visit_id`) REFERENCES `link_visit`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`deck_id`) REFERENCES `deck`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `deck_version`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `download_event_deck_idx` ON `download_event` (`deck_id`);--> statement-breakpoint
CREATE TABLE `slide_time` (
	`visit_id` text NOT NULL,
	`version_id` text NOT NULL,
	`slide_key` text NOT NULL,
	`slide_index` integer,
	`ms` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`visit_id`) REFERENCES `link_visit`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `deck_version`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `slide_time_uq` ON `slide_time` (`visit_id`,`version_id`,`slide_key`);--> statement-breakpoint
ALTER TABLE `deck_version` ADD `slide_count` integer;--> statement-breakpoint
ALTER TABLE `link_visit` ADD `deck_id` text REFERENCES deck(id);--> statement-breakpoint
ALTER TABLE `link_visit` ADD `visitor_id` text;--> statement-breakpoint
ALTER TABLE `link_visit` ADD `team` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `link_visit_deck_idx` ON `link_visit` (`deck_id`,`created_at`);