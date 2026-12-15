-- Add the columns in place so existing item rows, search triggers and indexes are preserved.
ALTER TABLE `item` ADD COLUMN `shelfCode` text
  CONSTRAINT "item_shelfCode_encoded" CHECK("shelfCode" IS NULL OR (typeof("shelfCode") = 'text' AND "shelfCode" <> '' AND length("shelfCode") <= 64));
--> statement-breakpoint
ALTER TABLE `itemRow` ADD COLUMN `shelfCode` text DEFAULT '' NOT NULL
  CONSTRAINT "itemRow_shelfCode_encoded" CHECK(typeof("shelfCode") = 'text' AND length("shelfCode") <= 64);
