CREATE TABLE `bucket_list_events` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`sport` text NOT NULL,
	`sort_order` integer NOT NULL,
	`snapback_rank` integer,
	`visibility` text DEFAULT 'public' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_bucket_list_events_order` ON `bucket_list_events` (`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_bucket_list_events_visibility` ON `bucket_list_events` (`visibility`);