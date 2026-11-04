CREATE TABLE `admin_members` (
	`user_id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`permissions` text NOT NULL,
	`updated` integer NOT NULL,
	`updated_by` text NOT NULL
);
