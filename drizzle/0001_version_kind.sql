ALTER TABLE `deck_version` ADD `kind` text DEFAULT 'html' NOT NULL;--> statement-breakpoint
UPDATE `deck_version` SET `kind` = substr(`file_path`, instr(`file_path`, 'original.') + 9);
