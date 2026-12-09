UPDATE `link_visit` SET `deck_id` = (SELECT `deck_id` FROM `public_link` WHERE `public_link`.`id` = `link_visit`.`link_id`) WHERE `deck_id` IS NULL;
--> statement-breakpoint
UPDATE `link_visit` SET `team` = 1 WHERE `email` IS NOT NULL AND lower(`email`) IN (SELECT lower(`email`) FROM `user`);
--> statement-breakpoint
INSERT OR IGNORE INTO `analytics_seen` (`user_id`, `deck_id`, `seen_at`)
  SELECT `owner_id`, `id`, CAST(unixepoch('subsec') * 1000 AS INTEGER) FROM `deck` WHERE `owner_id` IS NOT NULL
  UNION SELECT `user_id`, `deck_id`, CAST(unixepoch('subsec') * 1000 AS INTEGER) FROM `deck_share` WHERE `access` = 'upload';
