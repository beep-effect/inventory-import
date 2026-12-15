-- Add the editor's optional shelf code without rebuilding either table or disturbing its search triggers.
ALTER TABLE `item` ADD COLUMN `shelfCode` text
  CONSTRAINT "item_shelfCode_encoded" CHECK("shelfCode" IS NULL OR (typeof("shelfCode") = 'text' AND "shelfCode" <> '' AND length("shelfCode") <= 64))
  CONSTRAINT "item_shelfCode_trimmed" CHECK("shelfCode" IS NULL OR "shelfCode" = trim("shelfCode", char(9, 10, 11, 12, 13, 32, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288, 65279)));
--> statement-breakpoint
ALTER TABLE `itemRow` ADD COLUMN `shelfCode` text DEFAULT '' NOT NULL
  CONSTRAINT "itemRow_shelfCode_encoded" CHECK(typeof("shelfCode") = 'text' AND length("shelfCode") <= 64);
