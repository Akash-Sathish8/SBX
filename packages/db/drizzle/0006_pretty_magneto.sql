CREATE TABLE `tip_headers` (
	`tip_id` text PRIMARY KEY NOT NULL,
	`header` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`tip_id`) REFERENCES `tips`(`id`) ON UPDATE no action ON DELETE no action
);
