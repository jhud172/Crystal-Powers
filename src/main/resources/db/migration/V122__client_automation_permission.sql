ALTER TABLE client_request ADD COLUMN external_processing_allowed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE client_request ADD COLUMN external_processing_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_request ADD COLUMN external_processing_updated_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE automation_job ADD COLUMN permission_version INTEGER;
ALTER TABLE automation_job ADD COLUMN requested_by_owner UUID REFERENCES admin_account(id);
ALTER TABLE automation_job ADD COLUMN requested_by_team UUID REFERENCES team_account(id);
-- Pre-consent queued work is ineligible until a new, explicitly authorised job is created.
UPDATE automation_job SET permission_version=-1 WHERE external_allowed=TRUE;
