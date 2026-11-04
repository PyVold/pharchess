CREATE TABLE `game_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`game_key` text NOT NULL,
	`day` text NOT NULL,
	`source` text DEFAULT 'daily' NOT NULL,
	`created` integer NOT NULL,
	`lease` text NOT NULL,
	`result` text
);
--> statement-breakpoint
CREATE INDEX `game_reviews_user_day_idx` ON `game_reviews` (`user_id`,`day`);