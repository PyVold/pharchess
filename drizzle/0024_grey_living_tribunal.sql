CREATE TABLE `benefit_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`set_id` text DEFAULT '' NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	`expires` integer DEFAULT 0 NOT NULL,
	`reason` text NOT NULL,
	`revoked` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `benefit_grants_user_idx` ON `benefit_grants` (`user_id`);--> statement-breakpoint
CREATE TABLE `player_memberships` (
	`user_id` text PRIMARY KEY NOT NULL,
	`tier` text NOT NULL,
	`expires` integer DEFAULT 0 NOT NULL,
	`updated` integer NOT NULL
);
