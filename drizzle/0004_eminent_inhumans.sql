CREATE TABLE `player_ratings` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`category` text NOT NULL,
	`rating` integer DEFAULT 1200 NOT NULL,
	`games` integer DEFAULT 0 NOT NULL,
	`wins` integer DEFAULT 0 NOT NULL,
	`draws` integer DEFAULT 0 NOT NULL,
	`losses` integer DEFAULT 0 NOT NULL,
	`version` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ratings_user_idx` ON `player_ratings` (`user_id`);--> statement-breakpoint
CREATE INDEX `ratings_category_idx` ON `player_ratings` (`category`,`rating`);--> statement-breakpoint
ALTER TABLE `match_results` ADD `category` text;--> statement-breakpoint
ALTER TABLE `match_results` ADD `rating_nonce` text;--> statement-breakpoint
ALTER TABLE `match_results` ADD `white_before` integer;--> statement-breakpoint
ALTER TABLE `match_results` ADD `black_before` integer;--> statement-breakpoint
ALTER TABLE `match_results` ADD `white_delta` integer;