-- The next migration rebuilds public_link. Migrations run in one transaction, so its
-- PRAGMA foreign_keys=OFF does nothing and the DROP would cascade into link_visit.
CREATE TABLE `__saved_link_visit` AS SELECT * FROM `link_visit`;--> statement-breakpoint
DELETE FROM `link_visit`;
