-- ============================================================================
-- SCOPE — School Condition Observation and Prioritization Engine
-- Migration: 002_security_rls.sql (PRD v2.0 Security, RLS & Storage Hardening)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Enable Row Level Security (RLS) on all application tables
-- ----------------------------------------------------------------------------
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE priority_weights ENABLE ROW LEVEL SECURITY;
ALTER TABLE priority_weight_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_status_history ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 2. Table Policies:
--    - Read-only SELECT allowed for anon/authenticated (supports transparency)
--    - All writes (INSERT/UPDATE/DELETE) restricted strictly to service_role
--      so clients cannot bypass server-side Zod validation, Haversine checks,
--      anti-spam 409 checks, Layer 2 AI face-privacy 422 rejection, or RBAC.
-- ----------------------------------------------------------------------------

-- schools
DROP POLICY IF EXISTS "schools_public_read" ON schools;
CREATE POLICY "schools_public_read"
  ON schools FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "schools_service_role_all" ON schools;
CREATE POLICY "schools_service_role_all"
  ON schools FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- priority_weights
DROP POLICY IF EXISTS "priority_weights_public_read" ON priority_weights;
CREATE POLICY "priority_weights_public_read"
  ON priority_weights FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "priority_weights_service_role_all" ON priority_weights;
CREATE POLICY "priority_weights_service_role_all"
  ON priority_weights FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- priority_weight_history
DROP POLICY IF EXISTS "priority_weight_history_public_read" ON priority_weight_history;
CREATE POLICY "priority_weight_history_public_read"
  ON priority_weight_history FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "priority_weight_history_service_role_all" ON priority_weight_history;
CREATE POLICY "priority_weight_history_service_role_all"
  ON priority_weight_history FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- reports
DROP POLICY IF EXISTS "reports_public_read" ON reports;
CREATE POLICY "reports_public_read"
  ON reports FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "reports_service_role_all" ON reports;
CREATE POLICY "reports_service_role_all"
  ON reports FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- report_status_history
DROP POLICY IF EXISTS "report_status_history_public_read" ON report_status_history;
CREATE POLICY "report_status_history_public_read"
  ON report_status_history FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "report_status_history_service_role_all" ON report_status_history;
CREATE POLICY "report_status_history_service_role_all"
  ON report_status_history FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 3. Supabase Storage Hardening (300 KB limit + strict image MIME whitelist)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'report-photos',
    'report-photos',
    TRUE,
    307200,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
  ),
  (
    'completion-photos',
    'completion-photos',
    TRUE,
    307200,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage objects RLS policies:
-- Public read for social auditing transparency (only photos that passed Layer 2 privacy reach Storage)
DROP POLICY IF EXISTS "scope_photos_public_select" ON storage.objects;
CREATE POLICY "scope_photos_public_select"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('report-photos', 'completion-photos'));

-- Only server-side service_role can upload/modify/delete objects after Layer 2 AI privacy check passes
DROP POLICY IF EXISTS "scope_photos_service_role_write" ON storage.objects;
CREATE POLICY "scope_photos_service_role_write"
  ON storage.objects FOR ALL
  TO service_role
  USING (bucket_id IN ('report-photos', 'completion-photos'))
  WITH CHECK (bucket_id IN ('report-photos', 'completion-photos'));
