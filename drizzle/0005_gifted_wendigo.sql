CREATE TABLE `venue_amenities` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`type` text NOT NULL,
	`name` text,
	`level` text,
	`level_rank` integer,
	`section` text,
	`note` text,
	`source_url` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_venue_amenities_venue` ON `venue_amenities` (`venue_id`);--> statement-breakpoint
CREATE TABLE `venue_facts` (
	`venue_id` text PRIMARY KEY NOT NULL,
	`official_map_url` text,
	`created_at` text NOT NULL
);
