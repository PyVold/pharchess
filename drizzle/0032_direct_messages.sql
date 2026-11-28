CREATE TABLE `direct_message_state` (
	`user_id` text NOT NULL,
	`thread` text NOT NULL,
	`last_read` integer DEFAULT 0 NOT NULL,
	`muted` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `thread`)
);
--> statement-breakpoint
CREATE TABLE `direct_messages` (
	`sequence` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`thread` text NOT NULL,
	`sender` text NOT NULL,
	`recipient` text NOT NULL,
	`nonce` text NOT NULL,
	`body` text NOT NULL,
	`reply_to` integer,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `direct_messages_thread_idx` ON `direct_messages` (`thread`,`sequence`);--> statement-breakpoint
CREATE INDEX `direct_messages_recipient_idx` ON `direct_messages` (`recipient`,`thread`,`sequence`);--> statement-breakpoint
CREATE UNIQUE INDEX `direct_messages_nonce_idx` ON `direct_messages` (`sender`,`nonce`);