-- One stored photo can be shared by several receipt entries.
-- Existing photos are COPIED; the old columns stay (nullable) until a later
-- cleanup migration, so nothing is lost if something goes wrong.
BEGIN;

CREATE TABLE "ReceiptImage" (
    "id" TEXT NOT NULL,
    "imageData" BYTEA NOT NULL,
    "thumbData" BYTEA,
    "imageMime" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReceiptImage_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Receipt" ADD COLUMN "imageId" TEXT;

-- Identical photos within one household become one image. Its id is the id of
-- the oldest receipt that has it.
UPDATE "Receipt" AS r SET "imageId" = g."rep"
FROM (
    SELECT "id", first_value("id") OVER (
        PARTITION BY "householdId", "imageMime", md5("imageData")
        ORDER BY "createdAt", "id"
    ) AS "rep"
    FROM "Receipt"
) AS g
WHERE r."id" = g."id";

INSERT INTO "ReceiptImage" ("id", "imageData", "thumbData", "imageMime", "createdAt")
SELECT "id", "imageData", "thumbData", "imageMime", "createdAt"
FROM "Receipt"
WHERE "id" = "imageId";

ALTER TABLE "Receipt" ALTER COLUMN "imageId" SET NOT NULL;
ALTER TABLE "Receipt" ALTER COLUMN "imageData" DROP NOT NULL;
ALTER TABLE "Receipt" ALTER COLUMN "imageMime" DROP NOT NULL;

CREATE INDEX "Receipt_imageId_idx" ON "Receipt"("imageId");

ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_imageId_fkey"
    FOREIGN KEY ("imageId") REFERENCES "ReceiptImage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Remove an image together with the last receipt that uses it. A trigger covers
-- every way a receipt can disappear (delete button, expiry job, cascade from a
-- deleted user or household, manual deletion in a database tool).
CREATE FUNCTION "delete_orphan_receipt_image"() RETURNS trigger AS $$
BEGIN
    -- Lock first, so two simultaneous deletions cannot both keep the image.
    PERFORM 1 FROM "ReceiptImage" WHERE "id" = OLD."imageId" FOR UPDATE;
    DELETE FROM "ReceiptImage" AS i
    WHERE i."id" = OLD."imageId"
      AND NOT EXISTS (SELECT 1 FROM "Receipt" AS r WHERE r."imageId" = i."id");
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Receipt_delete_orphan_image"
    AFTER DELETE ON "Receipt"
    FOR EACH ROW EXECUTE FUNCTION "delete_orphan_receipt_image"();

COMMIT;
