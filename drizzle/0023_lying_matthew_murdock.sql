CREATE TABLE `shared_games` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`game_key` text NOT NULL,
	`pgn` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `shared_games_owner_key_idx` ON `shared_games` (`owner`,`game_key`);