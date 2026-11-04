CREATE TABLE `match_offers` (
	`id` text PRIMARY KEY NOT NULL,
	`a` text NOT NULL,
	`b` text NOT NULL,
	`a_started` integer NOT NULL,
	`b_started` integer NOT NULL,
	`seconds` integer NOT NULL,
	`increment` integer NOT NULL,
	`expires` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`a_accepted` integer DEFAULT 0 NOT NULL,
	`b_accepted` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `match_offers_a_idx` ON `match_offers` (`a`,`a_started`);--> statement-breakpoint
CREATE INDEX `match_offers_b_idx` ON `match_offers` (`b`,`b_started`);--> statement-breakpoint
ALTER TABLE `matchmaking` ADD `flexible` integer DEFAULT 0 NOT NULL;