CREATE TABLE `maintenance_status` (
	`id` text PRIMARY KEY NOT NULL,
	`started` integer NOT NULL,
	`finished` integer,
	`status` text NOT NULL
);
