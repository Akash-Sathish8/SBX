CREATE TABLE `section_synopses` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`target_id` text NOT NULL,
	`section` text NOT NULL,
	`body` text NOT NULL,
	`extra` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_section_synopses_target` ON `section_synopses` (`scope`,`target_id`,`section`);