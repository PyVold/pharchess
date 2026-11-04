CREATE TABLE `blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`target` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `blocks_owner_target_idx` ON `blocks` (`owner`,`target`);--> statement-breakpoint
CREATE TABLE `friendships` (
	`id` text PRIMARY KEY NOT NULL,
	`sender` text NOT NULL,
	`recipient` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `friends_recipient_idx` ON `friendships` (`recipient`);--> statement-breakpoint
CREATE INDEX `friends_sender_idx` ON `friendships` (`sender`);--> statement-breakpoint
CREATE TABLE `invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`sender` text NOT NULL,
	`recipient` text NOT NULL,
	`room_id` text NOT NULL,
	`created` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `invitations_recipient_idx` ON `invitations` (`recipient`,`created`);--> statement-breakpoint
CREATE TABLE `matchmaking` (
	`user_id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`seconds` integer NOT NULL,
	`rating` integer NOT NULL,
	`created` integer NOT NULL,
	`seen` integer NOT NULL,
	`room_id` text
);
--> statement-breakpoint
CREATE INDEX `matchmaking_waiting_idx` ON `matchmaking` (`seconds`,`seen`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`reporter` text NOT NULL,
	`room_id` text NOT NULL,
	`reason` text NOT NULL,
	`created` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `reports_created_idx` ON `reports` (`created`);--> statement-breakpoint
CREATE TABLE `request_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`window` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `social_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`avatar` text DEFAULT 'k' NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`seen` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_profiles_public_id_unique` ON `social_profiles` (`public_id`);