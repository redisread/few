CREATE TABLE `outfit_images` (
	`user_id` text NOT NULL,
	`outfit_id` text NOT NULL,
	`asset_id` text NOT NULL,
	PRIMARY KEY(`user_id`, `outfit_id`),
	FOREIGN KEY (`user_id`,`outfit_id`) REFERENCES `outfits`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`,`asset_id`) REFERENCES `assets`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `outfit_images_references` ON `outfit_images` (`user_id`,`asset_id`);--> statement-breakpoint
CREATE TABLE `outfit_items` (
	`user_id` text NOT NULL,
	`outfit_id` text NOT NULL,
	`item_id` text NOT NULL,
	`sort_order` integer NOT NULL,
	PRIMARY KEY(`user_id`, `outfit_id`, `item_id`),
	FOREIGN KEY (`user_id`,`outfit_id`) REFERENCES `outfits`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`,`item_id`) REFERENCES `items`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "outfit_item_order" CHECK("outfit_items"."sort_order">=0)
);
--> statement-breakpoint
CREATE INDEX `outfit_items_reverse` ON `outfit_items` (`user_id`,`item_id`,`outfit_id`);--> statement-breakpoint
CREATE TABLE `outfits` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`is_favorite` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "outfit_favorite" CHECK("outfits"."is_favorite" IN (0,1)),
	CONSTRAINT "outfit_name" CHECK(length(trim("outfits"."name"))>0)
);
--> statement-breakpoint
CREATE INDEX `outfits_updated` ON `outfits` (`user_id`,"updated_at" desc,`id`);--> statement-breakpoint
CREATE INDEX `outfits_favorites` ON `outfits` (`user_id`,`is_favorite`,"updated_at" desc,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `outfits_owner_id` ON `outfits` (`user_id`,`id`);
--> statement-breakpoint
CREATE TRIGGER outfit_images_ready_insert BEFORE INSERT ON outfit_images
WHEN NOT EXISTS (SELECT 1 FROM assets WHERE user_id=NEW.user_id AND id=NEW.asset_id AND status='ready')
BEGIN SELECT RAISE(ABORT,'ASSET_NOT_READY'); END;
--> statement-breakpoint
CREATE TRIGGER outfit_images_ready_update BEFORE UPDATE ON outfit_images
WHEN NOT EXISTS (SELECT 1 FROM assets WHERE user_id=NEW.user_id AND id=NEW.asset_id AND status='ready')
BEGIN SELECT RAISE(ABORT,'ASSET_NOT_READY'); END;
