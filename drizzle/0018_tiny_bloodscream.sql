CREATE TABLE `email_campaigns` (
	`id` text PRIMARY KEY NOT NULL,
	`subject` text NOT NULL,
	`preheader` text NOT NULL,
	`document` text NOT NULL,
	`direction` text NOT NULL,
	`category` text NOT NULL,
	`audience` text NOT NULL,
	`status` text NOT NULL,
	`scheduled` integer NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`actor` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `email_contacts` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`news` integer DEFAULT 0 NOT NULL,
	`tournaments` integer DEFAULT 0 NOT NULL,
	`matches` integer DEFAULT 0 NOT NULL,
	`token` text NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_contacts_token_unique` ON `email_contacts` (`token`);--> statement-breakpoint
CREATE INDEX `email_contacts_email_idx` ON `email_contacts` (`email`);--> statement-breakpoint
CREATE TABLE `email_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`user_id` text NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`token` text NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next` integer DEFAULT 0 NOT NULL,
	`lease` integer DEFAULT 0 NOT NULL,
	`started` integer DEFAULT 0 NOT NULL,
	`provider_id` text,
	`error` text DEFAULT '' NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `email_delivery_pending_idx` ON `email_deliveries` (`status`,`next`);--> statement-breakpoint
CREATE INDEX `email_delivery_campaign_idx` ON `email_deliveries` (`campaign_id`);--> statement-breakpoint
CREATE TABLE `email_suppressions` (
	`email` text PRIMARY KEY NOT NULL,
	`reason` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `email_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`subject` text NOT NULL,
	`preheader` text NOT NULL,
	`document` text NOT NULL,
	`direction` text NOT NULL,
	`category` text NOT NULL,
	`updated` integer NOT NULL
);
