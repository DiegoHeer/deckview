PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_public_link` (
	`id` text PRIMARY KEY NOT NULL,
	`deck_id` text,
	`name` text NOT NULL,
	`require_email` integer DEFAULT false NOT NULL,
	`allow_download` integer DEFAULT false NOT NULL,
	`allow_old_versions` integer DEFAULT false NOT NULL,
	`expires_at` integer,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	`label` text,
	FOREIGN KEY (`deck_id`) REFERENCES `deck`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_public_link`("id", "deck_id", "name", "require_email", "allow_download", "allow_old_versions", "expires_at", "revoked_at", "created_at", "label") SELECT "id", "deck_id", "name", "require_email", "allow_download", "allow_old_versions", "expires_at", "revoked_at", "created_at", "label" FROM `public_link`;--> statement-breakpoint
DROP TABLE `public_link`;--> statement-breakpoint
ALTER TABLE `__new_public_link` RENAME TO `public_link`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `public_link_name_unique` ON `public_link` (`name`);