-- Sépare les séances de vélo et d'elliptique sans invalider l'historique existant.
ALTER TABLE public.sessions
    ADD COLUMN IF NOT EXISTS activity_type TEXT NOT NULL DEFAULT 'cycling';

ALTER TABLE public.sessions
    DROP CONSTRAINT IF EXISTS sessions_activity_type_check,
    ADD CONSTRAINT sessions_activity_type_check
        CHECK (activity_type IN ('cycling', 'elliptical'));
