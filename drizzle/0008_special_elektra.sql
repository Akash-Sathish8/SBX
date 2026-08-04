CREATE TABLE `giveaway_entries` (
	`user_id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`venue_id` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
