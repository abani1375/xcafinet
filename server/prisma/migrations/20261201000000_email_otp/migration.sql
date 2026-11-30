ALTER TABLE "User"
ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

UPDATE "User"
SET "email" = NULL
WHERE "email" IS NOT NULL AND BTRIM("email") = '';

DO $$
BEGIN
  IF EXISTS (
    SELECT LOWER(BTRIM("email"))
    FROM "User"
    WHERE "email" IS NOT NULL
    GROUP BY LOWER(BTRIM("email"))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot normalize email addresses because duplicate accounts exist.';
  END IF;
END $$;

UPDATE "User"
SET "email" = LOWER(BTRIM("email"))
WHERE "email" IS NOT NULL;

ALTER TABLE "OtpChallenge"
ALTER COLUMN "phone" DROP NOT NULL;

ALTER TABLE "OtpChallenge"
ADD COLUMN "email" TEXT;

ALTER TABLE "OtpChallenge"
ADD CONSTRAINT "OtpChallenge_exactly_one_contact_check"
CHECK (("phone" IS NOT NULL AND "email" IS NULL) OR ("phone" IS NULL AND "email" IS NOT NULL));

CREATE INDEX "OtpChallenge_email_createdAt_idx" ON "OtpChallenge"("email", "createdAt");
