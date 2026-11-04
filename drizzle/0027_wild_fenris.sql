CREATE INDEX `game_reviews_day_idx` ON `game_reviews` (`day`,`user_id`);--> statement-breakpoint
CREATE INDEX `usage_searches_status_idx` ON `usage_searches` (`status`,`started`);