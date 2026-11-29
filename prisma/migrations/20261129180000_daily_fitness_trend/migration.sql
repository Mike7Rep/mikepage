CREATE TABLE "google_health_fitness_days" (
  "date" DATE PRIMARY KEY,
  "training_load" DOUBLE PRECISION,
  "points_per_day" DOUBLE PRECISION,
  "state" JSONB NOT NULL,
  "minutes" JSONB NOT NULL,
  "synced_through" TIMESTAMPTZ(3) NOT NULL
);
