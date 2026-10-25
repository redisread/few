CREATE TABLE `assets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`object_key` text NOT NULL,
	`status` text NOT NULL,
	`mime_type` text,
	`byte_size` integer,
	`width` integer,
	`height` integer,
	`upload_expires_at` integer NOT NULL,
	`upload_started_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "asset_status" CHECK("assets"."status" IN ('pending','uploading','ready','deleting','deleted')),
	CONSTRAINT "asset_ready_metadata" CHECK("assets"."status" != 'ready' OR ("assets"."mime_type" IS NOT NULL AND "assets"."mime_type" IN ('image/jpeg','image/png','image/webp') AND "assets"."byte_size" IS NOT NULL AND "assets"."byte_size">0 AND "assets"."width" IS NOT NULL AND "assets"."width">0 AND "assets"."height" IS NOT NULL AND "assets"."height">0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assets_object_key_unique` ON `assets` (`object_key`);--> statement-breakpoint
CREATE INDEX `assets_gc` ON `assets` (`status`,`updated_at`,`id`);--> statement-breakpoint
CREATE INDEX `assets_owner_created` ON `assets` (`user_id`,`created_at`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `assets_owner_id` ON `assets` (`user_id`,`id`);--> statement-breakpoint
CREATE TABLE `item_images` (
	`user_id` text NOT NULL,
	`item_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`user_id`, `item_id`, `position`),
	FOREIGN KEY (`user_id`,`item_id`) REFERENCES `items`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`,`asset_id`) REFERENCES `assets`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "item_images_position" CHECK("item_images"."position" BETWEEN 0 AND 4)
);
--> statement-breakpoint
CREATE INDEX `item_images_references` ON `item_images` (`user_id`,`asset_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `item_images_asset` ON `item_images` (`user_id`,`item_id`,`asset_id`);
--> statement-breakpoint
CREATE TRIGGER item_images_ready_insert BEFORE INSERT ON item_images
WHEN NOT EXISTS (SELECT 1 FROM assets WHERE user_id=NEW.user_id AND id=NEW.asset_id AND status='ready')
BEGIN SELECT RAISE(ABORT,'ASSET_NOT_READY'); END;
--> statement-breakpoint
CREATE TRIGGER item_images_ready_update BEFORE UPDATE ON item_images
WHEN NOT EXISTS (SELECT 1 FROM assets WHERE user_id=NEW.user_id AND id=NEW.asset_id AND status='ready')
BEGIN SELECT RAISE(ABORT,'ASSET_NOT_READY'); END;
