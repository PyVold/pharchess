CREATE TABLE `player_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `player_rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`room_id` text NOT NULL,
	`color` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `player_rooms_user_idx` ON `player_rooms` (`user_id`);