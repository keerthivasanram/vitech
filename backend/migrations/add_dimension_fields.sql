-- Migration: Add structured dimension fields to documents table
ALTER TABLE documents 
ADD COLUMN IF NOT EXISTS length_mm NUMERIC,
ADD COLUMN IF NOT EXISTS width_mm NUMERIC,
ADD COLUMN IF NOT EXISTS height_mm NUMERIC,
ADD COLUMN IF NOT EXISTS dimension_type VARCHAR(10),
ADD COLUMN IF NOT EXISTS area_mm2 NUMERIC,
ADD COLUMN IF NOT EXISTS volume_mm3 NUMERIC,
ADD COLUMN IF NOT EXISTS dimension_raw TEXT;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_docs_length ON documents(length_mm);
CREATE INDEX IF NOT EXISTS idx_docs_width ON documents(width_mm);
CREATE INDEX IF NOT EXISTS idx_docs_height ON documents(height_mm);
