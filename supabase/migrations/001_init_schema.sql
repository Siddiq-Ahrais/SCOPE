-- ============================================================================
-- SCOPE — School Condition Observation and Prioritization Engine
-- Migration: 001_init_schema.sql (PRD v2.0)
--
-- NOTE (Security Handoff):
-- Row Level Security (RLS), Auth/RBAC policies, and Supabase Storage bucket
-- policies are intentionally NOT enabled in this migration.
-- TODO(argon): Enable RLS and configure table + storage security policies here
--              or in a subsequent security migration (e.g. 002_security_rls.sql).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Utility trigger function for automatic updated_at maintenance
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. schools (Direktori SD Negeri percontohan + penanda 3T)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  npsn VARCHAR(16) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  district VARCHAR(120) NOT NULL,
  regency VARCHAR(120) NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  student_count INTEGER NOT NULL CHECK (student_count >= 1),
  student_count_source VARCHAR(32) NOT NULL DEFAULT 'referensi_publik'
    CHECK (student_count_source IN ('referensi_publik', 'input_manual')),
  is_remote_3t BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_schools_name ON schools (name);
CREATE INDEX IF NOT EXISTS idx_schools_is_remote_3t ON schools (is_remote_3t);

DROP TRIGGER IF EXISTS trg_schools_updated_at ON schools;
CREATE TRIGGER trg_schools_updated_at
  BEFORE UPDATE ON schools
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. priority_weights (Single active configuration row with weight guardrails)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS priority_weights (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  w_damage NUMERIC(4,2) NOT NULL DEFAULT 0.35,
  w_safety NUMERIC(4,2) NOT NULL DEFAULT 0.35,
  w_students NUMERIC(4,2) NOT NULL DEFAULT 0.15,
  w_waiting NUMERIC(4,2) NOT NULL DEFAULT 0.15,
  updated_by VARCHAR(64) NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_weights_sum_one
    CHECK (ROUND(w_damage + w_safety + w_students + w_waiting, 2) = 1.00),
  CONSTRAINT chk_weights_physical_safety_guardrail
    CHECK (w_damage >= 0.25 AND w_safety >= 0.25 AND (w_damage + w_safety) >= 0.60),
  CONSTRAINT chk_weights_students_waiting_bounds
    CHECK (w_students BETWEEN 0.05 AND 0.25 AND w_waiting BETWEEN 0.05 AND 0.25)
);

DROP TRIGGER IF EXISTS trg_priority_weights_updated_at ON priority_weights;
CREATE TRIGGER trg_priority_weights_updated_at
  BEFORE UPDATE ON priority_weights
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. priority_weight_history (Audit trail setiap perubahan bobot)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS priority_weight_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  weight_config_id INTEGER NOT NULL DEFAULT 1
    REFERENCES priority_weights(id) ON DELETE CASCADE,
  w_damage NUMERIC(4,2) NOT NULL,
  w_safety NUMERIC(4,2) NOT NULL,
  w_students NUMERIC(4,2) NOT NULL,
  w_waiting NUMERIC(4,2) NOT NULL,
  changed_by_role VARCHAR(64) NOT NULL DEFAULT 'admin_dinas',
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_weight_history_created_at
  ON priority_weight_history (created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. reports (Laporan kerusakan multi-foto, triase AI, verifikasi & skor)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_code VARCHAR(32) NOT NULL UNIQUE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
  category VARCHAR(32) NOT NULL
    CHECK (category IN ('atap', 'sanitasi', 'kelistrikan')),
  damage_scope VARCHAR(32) NOT NULL
    CHECK (damage_scope IN ('ruang_tertentu', 'fasilitas_bersama', 'seluruh_sekolah')),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 15),
  affected_students INTEGER NOT NULL CHECK (affected_students >= 1),
  existing_wait_months INTEGER NOT NULL DEFAULT 0 CHECK (existing_wait_months >= 0),

  -- Multi-photo evidence (1-5 objects: { index, url, size_kb, shot_type })
  photos_json JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(photos_json) = 'array'),
  -- Post-repair proof photos ({ index, url, size_kb }) required when status = 'completed'
  completion_photos_json JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(completion_photos_json) = 'array'),
  privacy_attested_at TIMESTAMPTZ NOT NULL,

  -- Location soft-guardrail (Haversine <= 500m)
  reported_lat DOUBLE PRECISION CHECK (reported_lat IS NULL OR reported_lat BETWEEN -90 AND 90),
  reported_lng DOUBLE PRECISION CHECK (reported_lng IS NULL OR reported_lng BETWEEN -180 AND 180),
  distance_from_school_m INTEGER CHECK (distance_from_school_m IS NULL OR distance_from_school_m >= 0),
  location_verified BOOLEAN NOT NULL DEFAULT FALSE,
  needs_field_verification BOOLEAN NOT NULL DEFAULT FALSE,

  -- Tiered verification for 3T schools
  verification_tier VARCHAR(32)
    CHECK (verification_tier IS NULL OR verification_tier IN ('dinas_kabupaten', 'korwil_3t')),

  -- AI Vision triage results (cached permanently, decision support only)
  ai_status VARCHAR(32) NOT NULL DEFAULT 'fallback_manual'
    CHECK (ai_status IN ('completed', 'fallback_manual')),
  ai_model_used VARCHAR(128),
  ai_severity VARCHAR(16)
    CHECK (ai_severity IS NULL OR ai_severity IN ('Ringan', 'Sedang', 'Berat')),
  ai_recommended_k SMALLINT
    CHECK (ai_recommended_k IS NULL OR ai_recommended_k IN (1, 3, 5)),
  ai_recommended_b SMALLINT
    CHECK (ai_recommended_b IS NULL OR ai_recommended_b BETWEEN 1 AND 5),
  ai_confidence NUMERIC(4,3)
    CHECK (ai_confidence IS NULL OR (ai_confidence >= 0 AND ai_confidence <= 1)),
  ai_hazard_summary TEXT,
  ai_detections_json JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(ai_detections_json) = 'array'),
  ai_checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(ai_checklist_json) = 'array'),
  ai_needs_manual_review BOOLEAN NOT NULL DEFAULT FALSE,

  -- Human-in-the-loop officer verification & deterministic scoring
  final_k SMALLINT CHECK (final_k IS NULL OR final_k BETWEEN 1 AND 5),
  final_b SMALLINT CHECK (final_b IS NULL OR final_b BETWEEN 1 AND 5),
  score_d SMALLINT NOT NULL CHECK (score_d BETWEEN 1 AND 5),
  score_t SMALLINT NOT NULL CHECK (score_t BETWEEN 1 AND 5),
  priority_score NUMERIC(4,2) NOT NULL CHECK (priority_score BETWEEN 1.00 AND 5.00),
  is_safety_fast_track BOOLEAN NOT NULL DEFAULT FALSE,
  ai_officer_agreed BOOLEAN,
  checklist_progress_json JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(checklist_progress_json) = 'array'),
  officer_notes TEXT,

  status VARCHAR(32) NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'verified', 'budgeted', 'in_progress', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Anti-spam partial unique index: 1 active (submitted/verified) report per school + category
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_report_per_school_category
  ON reports (school_id, category)
  WHERE status IN ('submitted', 'verified');

CREATE INDEX IF NOT EXISTS idx_reports_ranking
  ON reports (status, is_safety_fast_track DESC, priority_score DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_reports_school_id ON reports (school_id);
CREATE INDEX IF NOT EXISTS idx_reports_category ON reports (category);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports (created_at DESC);

DROP TRIGGER IF EXISTS trg_reports_updated_at ON reports;
CREATE TRIGGER trg_reports_updated_at
  BEFORE UPDATE ON reports
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. report_status_history (Jejak audit transisi 5 status berstempel waktu)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  from_status VARCHAR(32)
    CHECK (from_status IS NULL OR from_status IN ('submitted', 'verified', 'budgeted', 'in_progress', 'completed')),
  to_status VARCHAR(32) NOT NULL
    CHECK (to_status IN ('submitted', 'verified', 'budgeted', 'in_progress', 'completed')),
  changed_by_role VARCHAR(64) NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_history_report_created
  ON report_status_history (report_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 6. Supabase Storage Buckets (Open buckets for MVP — policies left for Argon)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('report-photos', 'report-photos', TRUE),
  ('completion-photos', 'completion-photos', TRUE)
ON CONFLICT (id) DO NOTHING;

-- TODO(argon): Add RLS policies on schools, priority_weights, priority_weight_history,
--              reports, report_status_history, and storage.objects for buckets
--              'report-photos' and 'completion-photos'.
