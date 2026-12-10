ALTER TABLE `shop_categories` MODIFY COLUMN `mapping_source` enum('auto','ai','admin');--> statement-breakpoint
ALTER TABLE `products` ADD `ai_category_id` int;--> statement-breakpoint
ALTER TABLE `shop_categories` ADD `conflicts` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_categories` ADD `mixed` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_categories` ADD `ai_checked_at` datetime;