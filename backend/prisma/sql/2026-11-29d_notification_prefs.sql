-- Preferencias de notificacao por usuario (aditivo e idempotente)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "notification_prefs" TEXT;
