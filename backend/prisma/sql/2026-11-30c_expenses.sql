-- Despesas da pelada para o saldo do caixa (aditivo e idempotente)
CREATE TABLE IF NOT EXISTS "expenses" (
  "id" TEXT PRIMARY KEY,
  "series_id" TEXT NOT NULL,
  "pelada_id" TEXT,
  "description" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "spent_at" TIMESTAMP(3) NOT NULL,
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "expenses_series_id_spent_at_idx" ON "expenses"("series_id", "spent_at");
