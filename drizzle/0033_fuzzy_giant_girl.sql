CREATE TABLE `room_spectators` (
	`room_id` text NOT NULL,
	`viewer` text NOT NULL,
	`seen` integer NOT NULL,
	PRIMARY KEY(`room_id`, `viewer`)
);
--> statement-breakpoint
CREATE INDEX `spectators_room_seen_idx` ON `room_spectators` (`room_id`,`seen`);--> statement-breakpoint
CREATE INDEX `spectators_seen_idx` ON `room_spectators` (`seen`);