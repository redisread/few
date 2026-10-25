CREATE TABLE `garment_types` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer NOT NULL,
	CONSTRAINT "garment_category" CHECK("garment_types"."category" IN ('top','bottom','onepiece','shoes','underwear','accessory')),
	CONSTRAINT "garment_sort" CHECK("garment_types"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE `item_scenes` (
	`user_id` text NOT NULL,
	`item_id` text NOT NULL,
	`scene_id` text NOT NULL,
	PRIMARY KEY(`user_id`, `item_id`, `scene_id`),
	FOREIGN KEY (`user_id`,`item_id`) REFERENCES `items`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`,`scene_id`) REFERENCES `scenes`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `item_scenes_filter` ON `item_scenes` (`user_id`,`scene_id`,`item_id`);--> statement-breakpoint
CREATE TABLE `item_seasons` (
	`user_id` text NOT NULL,
	`item_id` text NOT NULL,
	`season` text NOT NULL,
	PRIMARY KEY(`user_id`, `item_id`, `season`),
	FOREIGN KEY (`user_id`,`item_id`) REFERENCES `items`(`user_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "item_season" CHECK("item_seasons"."season" IN ('spring','summer','autumn','winter'))
);
--> statement-breakpoint
CREATE INDEX `item_seasons_filter` ON `item_seasons` (`user_id`,`season`,`item_id`);--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`type_id` text NOT NULL,
	`color_name` text,
	`color_hex` text,
	`brand` text,
	`purchased_on` text,
	`price_fen` integer,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`type_id`) REFERENCES `garment_types`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "items_price" CHECK("items"."price_fen" IS NULL OR ("items"."price_fen" >= 0 AND typeof("items"."price_fen") = 'integer')),
	CONSTRAINT "items_name" CHECK(length(trim("items"."name")) > 0)
);
--> statement-breakpoint
CREATE INDEX `items_owner_updated` ON `items` (`user_id`,"updated_at" desc,`id`);--> statement-breakpoint
CREATE INDEX `items_owner_type` ON `items` (`user_id`,`type_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `items_owner_id` ON `items` (`user_id`,`id`);--> statement-breakpoint
CREATE TABLE `scenes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`sort_order` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "scene_sort" CHECK("scenes"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scenes_owner_id` ON `scenes` (`user_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `scenes_owner_name` ON `scenes` (`user_id`,`normalized_name`);
--> statement-breakpoint
INSERT INTO garment_types (id, category, name, sort_order) VALUES
('top_tshirt','top','T-shirt',0),
('top_shirt','top','衬衫',1),
('top_sweatshirt','top','卫衣',2),
('top_sweater','top','毛衣',3),
('top_outerwear','top','外套',4),
('top_other','top','其他',5),
('bottom_trousers','bottom','长裤',6),
('bottom_shorts','bottom','短裤',7),
('bottom_skirt','bottom','半身裙',8),
('bottom_other','bottom','其他',9),
('onepiece_dress','onepiece','连衣裙',10),
('onepiece_jumpsuit','onepiece','连体裤',11),
('onepiece_other','onepiece','其他',12),
('shoes_sneakers','shoes','运动鞋',13),
('shoes_casual','shoes','休闲鞋',14),
('shoes_boots','shoes','靴子',15),
('shoes_sandals','shoes','凉鞋',16),
('shoes_other','shoes','其他',17),
('underwear_underpants','underwear','内裤',18),
('underwear_underwear','underwear','内衣',19),
('underwear_socks','underwear','袜子',20),
('underwear_other','underwear','其他',21),
('accessory_bag','accessory','包',22),
('accessory_hat','accessory','帽子',23),
('accessory_scarf','accessory','围巾',24),
('accessory_belt','accessory','腰带',25),
('accessory_jewelry','accessory','首饰',26),
('accessory_other','accessory','其他',27);
