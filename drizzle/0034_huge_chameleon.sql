CREATE TABLE `sprint_results` (
	`race` text NOT NULL,
	`player` text NOT NULL,
	`user_id` text,
	`score` integer NOT NULL,
	`finished` integer NOT NULL,
	PRIMARY KEY(`race`, `player`),
	FOREIGN KEY (`user_id`) REFERENCES `player_profiles`(`user_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sprint_user_idx` ON `sprint_results` (`user_id`);--> statement-breakpoint
CREATE INDEX `sprint_rank_idx` ON `sprint_results` (`race`,`score`,`finished`);