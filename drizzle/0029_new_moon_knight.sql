CREATE TABLE `bot_players` (
	`user_id` text PRIMARY KEY NOT NULL,
	`strength` integer NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`room_id` text,
	`last_played` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `bot_players_available_idx` ON `bot_players` (`enabled`,`room_id`,`last_played`);