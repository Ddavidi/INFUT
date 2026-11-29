-- Gols contra por jogador (estatistica da sumula e do ranking)
ALTER TABLE "pelada_players" ADD COLUMN IF NOT EXISTS "own_goals" INTEGER NOT NULL DEFAULT 0;
