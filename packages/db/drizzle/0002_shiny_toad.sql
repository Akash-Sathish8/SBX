CREATE TABLE `venue_visits` (
	`user_id` text NOT NULL,
	`venue_id` text NOT NULL,
	`ts` integer NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `venue_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_venue_visits_user` ON `venue_visits` (`user_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `alerts_opt_in` integer DEFAULT false NOT NULL;