CREATE TABLE "cash_flow_months" (
    "month" VARCHAR(7) PRIMARY KEY CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    "income_rappen" BIGINT NOT NULL CHECK ("income_rappen" >= 0),
    "expenses_rappen" BIGINT NOT NULL CHECK ("expenses_rappen" >= 0),
    "partial" BOOLEAN NOT NULL DEFAULT false
);
