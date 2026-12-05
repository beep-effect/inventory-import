ALTER TABLE `user` ADD COLUMN `username` text CONSTRAINT "user_username_encoded" CHECK("username" IS NULL OR typeof("username") = 'text');--> statement-breakpoint
CREATE UNIQUE INDEX `user_username_unique` ON `user` (`username`);
