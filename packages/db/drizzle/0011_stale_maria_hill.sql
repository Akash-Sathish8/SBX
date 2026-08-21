CREATE TABLE `checklist_items` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`kind` text NOT NULL,
	`label` text,
	`sport` text,
	`done` integer DEFAULT 0 NOT NULL,
	`ts` integer NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_checklist_items_user` ON `checklist_items` (`user_id`);