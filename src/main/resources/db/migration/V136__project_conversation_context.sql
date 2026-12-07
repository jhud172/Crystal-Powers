ALTER TABLE client_request ADD COLUMN conversation_processing_allowed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE client_request ADD COLUMN conversation_processing_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_request ADD COLUMN conversation_processing_updated_at TIMESTAMP WITH TIME ZONE;
CREATE TABLE automation_conversation_input (
 job_id UUID PRIMARY KEY REFERENCES automation_job(id),
 workspace_id UUID NOT NULL REFERENCES team_workspace(id),
 request_id UUID NOT NULL REFERENCES support_request(id),
 client_id UUID NOT NULL REFERENCES client_account(id),
 permission_version INTEGER NOT NULL,
 source_hash VARCHAR(64) NOT NULL,
 subject TEXT NOT NULL,
 payload TEXT NOT NULL,
 purged_at TIMESTAMP WITH TIME ZONE,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX automation_conversation_request ON automation_conversation_input(workspace_id,request_id,created_at);
