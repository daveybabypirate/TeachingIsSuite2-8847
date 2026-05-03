-- Add standards alignment field to assignments and lessons
ALTER TABLE `assignments` ADD COLUMN `standards` text;
--> statement-breakpoint
ALTER TABLE `lessons` ADD COLUMN `standards` text;
