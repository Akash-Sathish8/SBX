ALTER TABLE `reviews` ADD `visibility` text DEFAULT 'public' NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_reviews_created` ON `reviews` (`created_at`);--> statement-breakpoint
ALTER TABLE `tips` ADD `visibility` text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE `tips` ADD `updated_at` text;--> statement-breakpoint
CREATE INDEX `idx_tips_created` ON `tips` (`created_at`);--> statement-breakpoint
ALTER TABLE `users` ADD `role` text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `verified` integer DEFAULT false NOT NULL;