-- Nivel dos jogadores para o sorteio equilibrado (aditivo e idempotente)
CREATE TABLE IF NOT EXISTS "skill_ratings" (
  "id" TEXT PRIMARY KEY,
  "series_id" TEXT NOT NULL,
  "player_key" TEXT NOT NULL,
  "rating" INTEGER NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "skill_ratings_series_id_player_key_key" ON "skill_ratings"("series_id", "player_key");
