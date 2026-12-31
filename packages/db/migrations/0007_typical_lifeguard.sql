CREATE TABLE `demo_state` (
	`user_id` text PRIMARY KEY NOT NULL,
	`reset_boundary` integer DEFAULT -1 NOT NULL,
	`reset_token` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
