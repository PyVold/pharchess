CREATE TABLE `challenges` (
	`room_id` text PRIMARY KEY NOT NULL,
	`seconds` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `challenges_created_idx` ON `challenges` (`created`);--> statement-breakpoint
CREATE TABLE `room_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`color` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `messages_room_created_idx` ON `room_messages` (`room_id`,`created`);