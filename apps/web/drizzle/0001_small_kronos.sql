CREATE TABLE `wardrobe_revisions` (
	`user_id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`last_mutation_token` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "revision_nonnegative" CHECK("wardrobe_revisions"."revision" >= 0)
);
