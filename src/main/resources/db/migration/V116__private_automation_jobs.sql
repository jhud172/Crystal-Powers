CREATE TABLE automation_control (
 workspace_id UUID PRIMARY KEY REFERENCES team_workspace(id),
 paused BOOLEAN NOT NULL DEFAULT TRUE,
 local_enabled BOOLEAN NOT NULL DEFAULT FALSE,
 codex_enabled BOOLEAN NOT NULL DEFAULT FALSE,
 daily_work_seconds INTEGER NOT NULL DEFAULT 1800 CHECK (daily_work_seconds BETWEEN 0 AND 7200),
 version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE automation_job (
 id UUID PRIMARY KEY,
 workspace_id UUID NOT NULL REFERENCES team_workspace(id),
 request_id UUID NOT NULL REFERENCES support_request(id),
 submission_key UUID NOT NULL UNIQUE,
 correlation_id UUID NOT NULL,
 task_kind VARCHAR(30) NOT NULL CHECK (task_kind IN ('CLASSIFY','SUMMARISE','EXTRACT','DRAFT','PLAN','CODE','DEBUG','REVIEW')),
 external_allowed BOOLEAN NOT NULL DEFAULT FALSE,
 policy_version VARCHAR(40) NOT NULL,
 state VARCHAR(20) NOT NULL DEFAULT 'READY' CHECK (state IN ('READY','RUNNING','DEFERRED','SUCCEEDED','CANCELLED','DEAD')),
 attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 3),
 lease_token UUID,
 lease_until TIMESTAMP WITH TIME ZONE,
 deadline TIMESTAMP WITH TIME ZONE NOT NULL,
 provider VARCHAR(20),
 model VARCHAR(160),
 reason VARCHAR(60) NOT NULL DEFAULT 'QUEUED',
 evidence_ref VARCHAR(240),
 version INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ((state='RUNNING' AND lease_token IS NOT NULL AND lease_until IS NOT NULL) OR (state<>'RUNNING' AND lease_token IS NULL AND lease_until IS NULL))
);
CREATE INDEX automation_job_queue ON automation_job(workspace_id,state,created_at,id);
CREATE INDEX automation_job_request ON automation_job(request_id,created_at,id);
CREATE TABLE automation_attempt (
 job_id UUID NOT NULL REFERENCES automation_job(id),
 number INTEGER NOT NULL CHECK (number BETWEEN 1 AND 3),
 token UUID NOT NULL UNIQUE,
 provider VARCHAR(20) NOT NULL,
 model VARCHAR(160) NOT NULL,
 reason VARCHAR(60) NOT NULL,
 policy_version VARCHAR(40) NOT NULL,
 reserved_seconds INTEGER NOT NULL CHECK (reserved_seconds BETWEEN 1 AND 300),
 outcome VARCHAR(30) NOT NULL DEFAULT 'RUNNING',
 started_at TIMESTAMP WITH TIME ZONE NOT NULL,
 finished_at TIMESTAMP WITH TIME ZONE,
 PRIMARY KEY(job_id,number)
);
CREATE TABLE automation_event (
 id UUID PRIMARY KEY,
 job_id UUID NOT NULL REFERENCES automation_job(id),
 event_key VARCHAR(100) NOT NULL,
 kind VARCHAR(40) NOT NULL,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(job_id,event_key)
);
