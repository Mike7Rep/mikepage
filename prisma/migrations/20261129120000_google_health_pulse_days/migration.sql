CREATE TABLE "google_health_pulse_days" (
  "date" DATE PRIMARY KEY,
  "minutes" JSONB NOT NULL,
  "synced_through" TIMESTAMPTZ(3) NOT NULL
);
