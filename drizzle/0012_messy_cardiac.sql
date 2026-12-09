CREATE TABLE `comment` (
	`id` text PRIMARY KEY NOT NULL,
	`deck_id` text NOT NULL,
	`version_id` text NOT NULL,
	`slide_key` text NOT NULL,
	`slide_index` integer,
	`x` real,
	`y` real,
	`parent_id` text,
	`author_user_id` text,
	`author_email` text,
	`author_visitor_id` text,
	`author_verified` integer DEFAULT false NOT NULL,
	`link_id` text,
	`visit_id` text,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`edited_at` integer,
	`resolved_at` integer,
	`resolved_by` text,
	`deleted_at` integer,
	FOREIGN KEY (`deck_id`) REFERENCES `deck`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `deck_version`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `comment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`link_id`) REFERENCES `public_link`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`visit_id`) REFERENCES `link_visit`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `comment_deck_version_idx` ON `comment` (`deck_id`,`version_id`);--> statement-breakpoint
CREATE INDEX `comment_parent_idx` ON `comment` (`parent_id`);--> statement-breakpoint
CREATE INDEX `comment_visit_idx` ON `comment` (`visit_id`);--> statement-breakpoint
ALTER TABLE `public_link` ADD `allow_comments` integer DEFAULT false NOT NULL;