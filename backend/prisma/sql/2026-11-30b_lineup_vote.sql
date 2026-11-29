-- Selecao da pelada: escalacao votada por jogador (aditivo e idempotente)
ALTER TABLE "pelada_players" ADD COLUMN IF NOT EXISTS "lineup_vote" TEXT;
