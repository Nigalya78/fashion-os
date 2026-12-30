-- A picture for each category, stored like product photos.
ALTER TABLE "Category" ADD COLUMN "imageKey" TEXT NOT NULL DEFAULT '';
