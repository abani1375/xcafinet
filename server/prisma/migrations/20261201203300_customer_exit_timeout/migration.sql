ALTER TABLE "Conversation"
ADD COLUMN "customerExitAt" TIMESTAMP(3);

CREATE INDEX "Conversation_type_status_customerExitAt_idx"
ON "Conversation"("type", "status", "customerExitAt");
