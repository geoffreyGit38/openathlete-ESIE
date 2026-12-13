-- A planned session the athlete said they did not do, and why
ALTER TABLE "event_training" ADD COLUMN "skipped_at" TIMESTAMP(3),
ADD COLUMN "skip_reason" TEXT;

-- The load of a session done without a recording sits on the session itself
ALTER TABLE "training_load_entry" ALTER COLUMN "activity_id" DROP NOT NULL,
ADD COLUMN "training_id" INTEGER;

ALTER TABLE "training_load_entry" ADD CONSTRAINT "training_load_entry_activity_or_training"
  CHECK (("activity_id" IS NULL) <> ("training_id" IS NULL));

CREATE UNIQUE INDEX "training_load_entry_calculation_id_training_id_key" ON "training_load_entry"("calculation_id", "training_id");

CREATE INDEX "training_load_entry_training_id_idx" ON "training_load_entry"("training_id");

ALTER TABLE "training_load_entry" ADD CONSTRAINT "training_load_entry_training_id_fkey" FOREIGN KEY ("training_id") REFERENCES "event_training"("event_training_id") ON DELETE CASCADE ON UPDATE CASCADE;
