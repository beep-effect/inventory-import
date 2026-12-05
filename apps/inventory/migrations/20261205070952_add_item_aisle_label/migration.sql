ALTER TABLE "item" ADD COLUMN "aisleLabel" text
  CONSTRAINT "item_aisleLabel_encoded" CHECK("aisleLabel" IS NULL OR typeof("aisleLabel") = 'text');
