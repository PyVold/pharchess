CREATE TABLE `match_results` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`round` integer NOT NULL,
	`white_user_id` text,
	`black_user_id` text,
	`result` text NOT NULL,
	`finished` integer NOT NULL,
	`snapshot` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `results_white_idx` ON `match_results` (`white_user_id`);--> statement-breakpoint
CREATE INDEX `results_black_idx` ON `match_results` (`black_user_id`);--> statement-breakpoint
CREATE INDEX `results_finished_idx` ON `match_results` (`finished`);