ALTER TABLE "Conversation" ADD COLUMN "systemKey" TEXT;

WITH keeper AS (
  SELECT "id"
  FROM "Conversation"
  WHERE "type" = 'COLLEAGUE'
  ORDER BY "createdAt", "id"
  LIMIT 1
)
INSERT INTO "ConversationParticipant" ("conversationId", "userId", "lastReadAt", "joinedAt")
SELECT keeper."id", participant."userId", participant."lastReadAt", participant."joinedAt"
FROM keeper
JOIN "Conversation" duplicate ON duplicate."type" = 'COLLEAGUE'
JOIN "ConversationParticipant" participant ON participant."conversationId" = duplicate."id"
ON CONFLICT ("conversationId", "userId") DO NOTHING;

WITH keeper AS (
  SELECT "id"
  FROM "Conversation"
  WHERE "type" = 'COLLEAGUE'
  ORDER BY "createdAt", "id"
  LIMIT 1
)
UPDATE "Message" message
SET "conversationId" = keeper."id"
FROM keeper
JOIN "Conversation" duplicate ON duplicate."type" = 'COLLEAGUE'
WHERE message."conversationId" = duplicate."id"
  AND duplicate."id" <> keeper."id";

WITH keeper AS (
  SELECT "id"
  FROM "Conversation"
  WHERE "type" = 'COLLEAGUE'
  ORDER BY "createdAt", "id"
  LIMIT 1
)
DELETE FROM "Conversation" duplicate
USING keeper
WHERE duplicate."type" = 'COLLEAGUE'
  AND duplicate."id" <> keeper."id";

UPDATE "Conversation"
SET "systemKey" = 'staff:colleague-team', "status" = 'OPEN', "updatedAt" = CURRENT_TIMESTAMP
WHERE "type" = 'COLLEAGUE';

INSERT INTO "Conversation" ("id", "type", "status", "createdAt", "updatedAt", "systemKey")
SELECT gen_random_uuid(), 'COLLEAGUE', 'OPEN', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'staff:colleague-team'
WHERE NOT EXISTS (
  SELECT 1 FROM "Conversation" WHERE "systemKey" = 'staff:colleague-team'
);

INSERT INTO "ConversationParticipant" ("conversationId", "userId")
SELECT conversation."id", staff."id"
FROM "Conversation" conversation
CROSS JOIN "User" staff
WHERE conversation."systemKey" = 'staff:colleague-team'
  AND staff."role" IN ('ADMIN', 'OPERATOR')
  AND staff."isActive" = TRUE
ON CONFLICT ("conversationId", "userId") DO NOTHING;

INSERT INTO "Conversation" ("id", "type", "status", "operatorId", "createdAt", "updatedAt", "systemKey")
SELECT gen_random_uuid(), 'ADMIN_PRIVATE', 'OPEN', operator."id", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
       'staff:manager:' || operator."id"::TEXT
FROM "User" operator
WHERE operator."role" = 'OPERATOR'
  AND operator."isActive" = TRUE
  AND NOT EXISTS (
    SELECT 1
    FROM "Conversation" existing
    WHERE existing."systemKey" = 'staff:manager:' || operator."id"::TEXT
  );

INSERT INTO "ConversationParticipant" ("conversationId", "userId")
SELECT manager."id", manager."operatorId"
FROM "Conversation" manager
WHERE manager."systemKey" LIKE 'staff:manager:%'
  AND manager."operatorId" IS NOT NULL
ON CONFLICT ("conversationId", "userId") DO NOTHING;

INSERT INTO "ConversationParticipant" ("conversationId", "userId")
SELECT manager."id", admin."id"
FROM "Conversation" manager
CROSS JOIN "User" admin
WHERE manager."systemKey" LIKE 'staff:manager:%'
  AND admin."role" = 'ADMIN'
  AND admin."isActive" = TRUE
ON CONFLICT ("conversationId", "userId") DO NOTHING;

CREATE UNIQUE INDEX "Conversation_systemKey_key" ON "Conversation"("systemKey");
