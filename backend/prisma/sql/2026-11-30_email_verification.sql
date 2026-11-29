-- Confirmacao de e-mail por codigo (aditivo e idempotente; contas antigas ficam confirmadas)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verify_required" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_code_hash" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_code_expires_at" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_code_attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_code_sent_at" TIMESTAMP(3);
