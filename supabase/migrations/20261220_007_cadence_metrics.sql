-- CYCLODASH — cadence metrics from Bluetooth Cycling Speed and Cadence sensors
-- The values are optional so older sessions and non-cadence trainers remain valid.

ALTER TABLE public.sessions
    ADD COLUMN IF NOT EXISTS avg_cadence_rpm DOUBLE PRECISION DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_cadence_rpm DOUBLE PRECISION DEFAULT 0;

ALTER TABLE public.sessions
    DROP CONSTRAINT IF EXISTS sessions_avg_cadence_rpm_check,
    ADD CONSTRAINT sessions_avg_cadence_rpm_check CHECK (avg_cadence_rpm >= 0 AND avg_cadence_rpm <= 250),
    DROP CONSTRAINT IF EXISTS sessions_max_cadence_rpm_check,
    ADD CONSTRAINT sessions_max_cadence_rpm_check CHECK (max_cadence_rpm >= 0 AND max_cadence_rpm <= 250);
