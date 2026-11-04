CREATE TABLE `tournament_notices` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`payload` text NOT NULL,
	`created` integer NOT NULL,
	`sent` integer DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tournament_notices_pending_idx` ON `tournament_notices` (`sent`,`created`);--> statement-breakpoint
ALTER TABLE `push_subscriptions` ADD `p256dh` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `push_subscriptions` ADD `auth` text DEFAULT '' NOT NULL;