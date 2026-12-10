CREATE TABLE `click_sources` (
	`day` date NOT NULL,
	`shop_id` int NOT NULL,
	`category_id` int NOT NULL DEFAULT 0,
	`source` enum('search','category','shop','home','other') NOT NULL,
	`query` varchar(100) NOT NULL DEFAULT '',
	`count` int NOT NULL DEFAULT 0,
	CONSTRAINT `click_sources_day_shop_id_category_id_source_query_pk` PRIMARY KEY(`day`,`shop_id`,`category_id`,`source`,`query`)
);
--> statement-breakpoint
CREATE TABLE `daily_visitors` (
	`day` date NOT NULL,
	`visitor_hash` varchar(64) NOT NULL,
	CONSTRAINT `daily_visitors_day_visitor_hash_pk` PRIMARY KEY(`day`,`visitor_hash`)
);
--> statement-breakpoint
CREATE TABLE `page_views` (
	`day` date NOT NULL,
	`kind` enum('home','category','shop','search','other') NOT NULL,
	`key` varchar(120) NOT NULL DEFAULT '',
	`views` int NOT NULL DEFAULT 0,
	CONSTRAINT `page_views_day_kind_key_pk` PRIMARY KEY(`day`,`kind`,`key`)
);
--> statement-breakpoint
CREATE TABLE `search_queries` (
	`day` date NOT NULL,
	`query` varchar(100) NOT NULL,
	`searches` int NOT NULL DEFAULT 0,
	`zero_results` int NOT NULL DEFAULT 0,
	`clicks` int NOT NULL DEFAULT 0,
	CONSTRAINT `search_queries_day_query_pk` PRIMARY KEY(`day`,`query`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(190) NOT NULL,
	`name` varchar(120) NOT NULL,
	`password_hash` varchar(100) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`last_login_at` datetime,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE INDEX `click_sources_query_idx` ON `click_sources` (`query`,`day`);--> statement-breakpoint
CREATE INDEX `page_views_kind_key_idx` ON `page_views` (`kind`,`key`,`day`);