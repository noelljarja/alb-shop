CREATE TABLE IF NOT EXISTS `gift_chats` (
	`id` varchar(36) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`locale` varchar(2) NOT NULL,
	`message` varchar(300),
	`request` json NOT NULL,
	`ideas` json NOT NULL,
	`results` int NOT NULL DEFAULT 0,
	`fell_short` boolean NOT NULL DEFAULT false,
	`rating` int,
	`reason` varchar(20),
	`reviewed_at` datetime,
	CONSTRAINT `gift_chats_id` PRIMARY KEY(`id`),
	INDEX `gift_chats_review_idx` (`reviewed_at`,`created_at`),
	INDEX `gift_chats_created_idx` (`created_at`)
);
