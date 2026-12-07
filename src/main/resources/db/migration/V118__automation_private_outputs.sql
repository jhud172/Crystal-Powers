CREATE TABLE automation_output (
 job_id UUID PRIMARY KEY REFERENCES automation_job(id),
 payload TEXT NOT NULL,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE automation_provider_health (
 workspace_id UUID NOT NULL REFERENCES team_workspace(id),
 provider VARCHAR(20) NOT NULL CHECK (provider IN ('LOCAL','CODEX')),
 failure_count INTEGER NOT NULL DEFAULT 0,
 open_until TIMESTAMP WITH TIME ZONE,
 last_outcome VARCHAR(30) NOT NULL,
 updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(workspace_id,provider)
);
