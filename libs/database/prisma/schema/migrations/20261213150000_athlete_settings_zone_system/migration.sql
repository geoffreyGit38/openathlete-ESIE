-- The zone system an athlete trains by: 'coggan' or 'esie' (null: OpenAthlete's default)
ALTER TABLE "athlete_settings" ADD COLUMN "zone_system" TEXT;
