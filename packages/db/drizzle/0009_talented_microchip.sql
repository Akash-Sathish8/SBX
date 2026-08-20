CREATE TABLE `experiences` (
	`id` text PRIMARY KEY NOT NULL,
	`rank` integer NOT NULL,
	`name` text NOT NULL,
	`location` text NOT NULL,
	`sport` text NOT NULL,
	`fans` real NOT NULL,
	`food` real NOT NULL,
	`unique` real NOT NULL,
	`stadium` real NOT NULL,
	`final` real NOT NULL,
	`image` text,
	`venue_id` text,
	`visibility` text DEFAULT 'public' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_experiences_rank` ON `experiences` (`rank`);--> statement-breakpoint
CREATE INDEX `idx_experiences_venue` ON `experiences` (`venue_id`);--> statement-breakpoint
CREATE INDEX `idx_experiences_visibility` ON `experiences` (`visibility`);