-- Mesures optionnelles FTMS / Domyos legacy. Les anciennes séances restent valides.
ALTER TABLE public.sessions
    ADD COLUMN IF NOT EXISTS calories_source TEXT DEFAULT 'estimated_from_work',
    ADD COLUMN IF NOT EXISTS avg_resistance_level DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS max_resistance_level DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS avg_heart_rate_bpm DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS max_heart_rate_bpm DOUBLE PRECISION;

ALTER TABLE public.sessions
    DROP CONSTRAINT IF EXISTS sessions_calories_source_check,
    ADD CONSTRAINT sessions_calories_source_check
        CHECK (calories_source IN ('measured', 'estimated_from_work'));

ALTER TABLE public.sessions
    DROP CONSTRAINT IF EXISTS sessions_heart_rate_check,
    ADD CONSTRAINT sessions_heart_rate_check
        CHECK (avg_heart_rate_bpm IS NULL OR (avg_heart_rate_bpm >= 0 AND avg_heart_rate_bpm <= 250));
