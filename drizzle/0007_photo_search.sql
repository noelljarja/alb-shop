CREATE TABLE IF NOT EXISTS `product_images` (
	`product_id` bigint NOT NULL,
	`image_hash` char(16) NOT NULL,
	`vector` varbinary(384),
	`checked_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `product_images_product_id` PRIMARY KEY(`product_id`)
);
