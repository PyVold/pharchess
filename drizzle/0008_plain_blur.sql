CREATE TABLE `room_presence` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`round` integer NOT NULL,
	`color` text NOT NULL,
	`seen` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `presence_room_round_idx` ON `room_presence` (`room_id`,`round`);