-- Migration: Grant permissions and set default privileges for authenticated role
-- Idempotent statements to ensure proper access control

-- Grant schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Grant full table permissions to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- Grant sequence permissions to authenticated users
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Set default privileges for future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;