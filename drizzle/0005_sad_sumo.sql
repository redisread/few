CREATE TABLE `deletion_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "batch_kind" CHECK("deletion_batches"."kind" IN ('item_only','item_with_outfits','outfit_only'))
);
--> statement-breakpoint
CREATE INDEX `batch_history` ON `deletion_batches` (`user_id`,"created_at" desc,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `batch_owner_id` ON `deletion_batches` (`user_id`,`id`);--> statement-breakpoint
CREATE TABLE `item_clearances` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`item_id` text NOT NULL,
	`cleared_on` text NOT NULL,
	`disposition` text NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL,
	`restored_at` integer,
	`restore_source` text,
	FOREIGN KEY (`user_id`,`item_id`) REFERENCES `items`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "clearance_disposition" CHECK("item_clearances"."disposition" IN ('sold','donated','discarded','other')),
	CONSTRAINT "clearance_restore" CHECK(("item_clearances"."restored_at" IS NULL AND "item_clearances"."restore_source" IS NULL) OR ("item_clearances"."restored_at" IS NOT NULL AND "item_clearances"."restore_source" IS NOT NULL AND "item_clearances"."restored_at">="item_clearances"."created_at" AND "item_clearances"."restore_source" IN ('clearance_restore','trash_restore')))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `clearance_open` ON `item_clearances` (`user_id`,`item_id`) WHERE "item_clearances"."restored_at" IS NULL;--> statement-breakpoint
CREATE INDEX `clearance_history` ON `item_clearances` (`user_id`,`item_id`,"created_at" desc,`id`);--> statement-breakpoint
CREATE INDEX `clearance_current_date` ON `item_clearances` (`user_id`,`cleared_on`,`item_id`) WHERE "item_clearances"."restored_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `clearance_owner_id` ON `item_clearances` (`user_id`,`id`);--> statement-breakpoint
CREATE TABLE `item_deletions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`batch_id` text NOT NULL,
	`item_id` text NOT NULL,
	`restored_at` integer,
	FOREIGN KEY (`user_id`,`item_id`) REFERENCES `items`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`,`batch_id`) REFERENCES `deletion_batches`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_deletion_open` ON `item_deletions` (`user_id`,`item_id`) WHERE "item_deletions"."restored_at" IS NULL;--> statement-breakpoint
CREATE INDEX `item_deletion_batch` ON `item_deletions` (`user_id`,`batch_id`) WHERE "item_deletions"."restored_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `item_deletion_member` ON `item_deletions` (`user_id`,`batch_id`,`item_id`);--> statement-breakpoint
CREATE TABLE `outfit_deletions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`batch_id` text NOT NULL,
	`outfit_id` text NOT NULL,
	`restored_at` integer,
	FOREIGN KEY (`user_id`,`outfit_id`) REFERENCES `outfits`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`,`batch_id`) REFERENCES `deletion_batches`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outfit_deletion_open` ON `outfit_deletions` (`user_id`,`outfit_id`) WHERE "outfit_deletions"."restored_at" IS NULL;--> statement-breakpoint
CREATE INDEX `outfit_deletion_batch` ON `outfit_deletions` (`user_id`,`batch_id`) WHERE "outfit_deletions"."restored_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `outfit_deletion_member` ON `outfit_deletions` (`user_id`,`batch_id`,`outfit_id`);