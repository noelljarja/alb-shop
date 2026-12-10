CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`parent_id` int,
	`slug` varchar(120) NOT NULL,
	`name_sq` varchar(150) NOT NULL,
	`name_en` varchar(150) NOT NULL,
	`icon` varchar(16),
	`keywords` json NOT NULL,
	`sort` int NOT NULL DEFAULT 0,
	`product_count` int NOT NULL DEFAULT 0,
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_slug_uq` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `exchange_rates` (
	`currency` varchar(3) NOT NULL,
	`rate_to_all` decimal(14,6) NOT NULL,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`manual` boolean NOT NULL DEFAULT false,
	CONSTRAINT `exchange_rates_currency` PRIMARY KEY(`currency`)
);
--> statement-breakpoint
CREATE TABLE `product_clicks` (
	`product_id` bigint NOT NULL,
	`shop_id` int NOT NULL,
	`day` date NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	CONSTRAINT `product_clicks_product_id_day_pk` PRIMARY KEY(`product_id`,`day`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`shop_id` int NOT NULL,
	`external_id` varchar(191) NOT NULL,
	`name` varchar(500) NOT NULL,
	`name_normalized` varchar(600) NOT NULL,
	`brand` varchar(150),
	`description_short` varchar(500),
	`url` varchar(1000) NOT NULL,
	`image_url` varchar(1000),
	`price` decimal(14,2),
	`sale_price` decimal(14,2),
	`currency` varchar(3) NOT NULL DEFAULT 'ALL',
	`price_all` decimal(14,2),
	`in_stock` boolean NOT NULL DEFAULT true,
	`shop_category_id` int,
	`category_id` int,
	`highlight_score` int NOT NULL DEFAULT 0,
	`clicks` int NOT NULL DEFAULT 0,
	`first_seen_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`last_seen_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`last_run_id` varchar(64),
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_shop_ext_uq` UNIQUE(`shop_id`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` varchar(100) NOT NULL,
	`value` json NOT NULL,
	CONSTRAINT `settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `shop_candidates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`domain` varchar(255) NOT NULL,
	`url` varchar(500) NOT NULL,
	`name` varchar(200),
	`found_via` varchar(100) NOT NULL,
	`detected_platform` varchar(30),
	`country` varchar(2),
	`language_score` int,
	`signals` json,
	`score` int NOT NULL DEFAULT 0,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`reviewed_at` datetime,
	CONSTRAINT `shop_candidates_id` PRIMARY KEY(`id`),
	CONSTRAINT `shop_candidates_domain_uq` UNIQUE(`domain`)
);
--> statement-breakpoint
CREATE TABLE `shop_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`shop_id` int NOT NULL,
	`external_id` varchar(191) NOT NULL,
	`name` varchar(255) NOT NULL,
	`path` varchar(1000),
	`url` varchar(1000),
	`mapped_category_id` int,
	`mapping_source` enum('auto','admin'),
	`product_count` int NOT NULL DEFAULT 0,
	CONSTRAINT `shop_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `shop_categories_uq` UNIQUE(`shop_id`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `shop_suggestions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`url` varchar(500) NOT NULL,
	`name` varchar(200),
	`note` varchar(1000),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`processed` boolean NOT NULL DEFAULT false,
	CONSTRAINT `shop_suggestions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shops` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(120) NOT NULL,
	`name` varchar(200) NOT NULL,
	`url` varchar(500) NOT NULL,
	`domain` varchar(255) NOT NULL,
	`logo_url` varchar(1000),
	`country` enum('AL','XK','MK','ME') NOT NULL DEFAULT 'AL',
	`currency` varchar(3) NOT NULL DEFAULT 'ALL',
	`platform` enum('woocommerce','shopify','prestashop','opencart','magento','generic','custom','browser') NOT NULL DEFAULT 'generic',
	`needs_browser` boolean NOT NULL DEFAULT false,
	`adapter_config` json,
	`status` enum('active','paused','error','pending') NOT NULL DEFAULT 'active',
	`ships_to_al` boolean NOT NULL DEFAULT true,
	`language_score` int,
	`description_sq` text,
	`description_en` text,
	`product_count` int NOT NULL DEFAULT 0,
	`last_synced_at` datetime,
	`next_sync_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`sync_interval_hours` int NOT NULL DEFAULT 24,
	`sync_cursor` json,
	`current_run_id` varchar(64),
	`lease_until` datetime,
	`lease_run_id` varchar(64),
	`last_error` text,
	`consecutive_errors` int NOT NULL DEFAULT 0,
	`source` enum('seed','discovered','manual','suggested') NOT NULL DEFAULT 'manual',
	`featured` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `shops_id` PRIMARY KEY(`id`),
	CONSTRAINT `shops_slug_uq` UNIQUE(`slug`),
	CONSTRAINT `shops_domain_uq` UNIQUE(`domain`)
);
--> statement-breakpoint
CREATE TABLE `sync_runs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`shop_id` int NOT NULL,
	`run_id` varchar(64) NOT NULL,
	`github_run_url` varchar(500),
	`started_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`finished_at` datetime,
	`status` enum('running','success','partial','error') NOT NULL DEFAULT 'running',
	`pages` int NOT NULL DEFAULT 0,
	`upserted` int NOT NULL DEFAULT 0,
	`deactivated` int NOT NULL DEFAULT 0,
	`error` text,
	CONSTRAINT `sync_runs_id` PRIMARY KEY(`id`),
	CONSTRAINT `sync_runs_run_uq` UNIQUE(`run_id`,`shop_id`)
);
--> statement-breakpoint
CREATE INDEX `categories_parent_idx` ON `categories` (`parent_id`);--> statement-breakpoint
CREATE INDEX `product_clicks_shop_day_idx` ON `product_clicks` (`shop_id`,`day`);--> statement-breakpoint
CREATE INDEX `products_shop_active_idx` ON `products` (`shop_id`,`active`);--> statement-breakpoint
CREATE INDEX `products_cat_active_idx` ON `products` (`category_id`,`active`);--> statement-breakpoint
CREATE INDEX `products_price_idx` ON `products` (`active`,`price_all`);--> statement-breakpoint
CREATE INDEX `shop_candidates_status_idx` ON `shop_candidates` (`status`,`score`);--> statement-breakpoint
CREATE INDEX `shop_categories_mapped_idx` ON `shop_categories` (`mapped_category_id`);--> statement-breakpoint
CREATE INDEX `shops_due_idx` ON `shops` (`status`,`next_sync_at`);--> statement-breakpoint
CREATE INDEX `sync_runs_shop_idx` ON `sync_runs` (`shop_id`,`started_at`);