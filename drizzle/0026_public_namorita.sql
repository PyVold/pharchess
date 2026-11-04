CREATE TABLE `usage_events` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`target` text DEFAULT '' NOT NULL,
	`mode` text DEFAULT '' NOT NULL,
	`user_id` text,
	`visitor` text NOT NULL,
	`day` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `usage_events_day_kind_idx` ON `usage_events` (`day`,`kind`);--> statement-breakpoint
CREATE INDEX `usage_events_user_day_idx` ON `usage_events` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `usage_searches` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`started` integer NOT NULL,
	`finished` integer,
	`seconds` integer NOT NULL,
	`increment` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`room_id` text
);
--> statement-breakpoint
CREATE INDEX `usage_searches_day_idx` ON `usage_searches` (`day`);--> statement-breakpoint
CREATE INDEX `usage_searches_user_started_idx` ON `usage_searches` (`user_id`,`started`);