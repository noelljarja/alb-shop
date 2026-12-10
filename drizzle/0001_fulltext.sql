-- Full-text search over product names and brands (accent-insensitive via utf8mb4_unicode_ci + normalized column).
ALTER TABLE `products` ADD FULLTEXT INDEX `products_ft` (`name_normalized`, `brand`);
