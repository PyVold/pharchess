CREATE TABLE `admin_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target` text NOT NULL,
	`detail` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `admin_audit_created_idx` ON `admin_audit` (`created`);--> statement-breakpoint
CREATE TABLE `admin_controls` (
	`user_id` text PRIMARY KEY NOT NULL,
	`play_until` integer DEFAULT 0 NOT NULL,
	`chat_until` integer DEFAULT 0 NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `admin_reviews` (
	`match_id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'reviewing' NOT NULL,
	`note` text NOT NULL,
	`reviewer` text NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `platform_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `player_daily_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`seen` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `daily_activity_day_idx` ON `player_daily_activity` (`day`);