ALTER TABLE `social_profiles` ADD `friend_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `social_profiles_friend_code_unique` ON `social_profiles` (`friend_code`);