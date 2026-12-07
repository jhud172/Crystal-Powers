CREATE TABLE communication_control (
 workspace_id UUID PRIMARY KEY REFERENCES team_workspace(id),
 enabled BOOLEAN NOT NULL DEFAULT FALSE,
 policy VARCHAR(60) NOT NULL DEFAULT 'routine-correspondence-v1',
 version INTEGER NOT NULL DEFAULT 0,
 daily_limit INTEGER NOT NULL DEFAULT 20 CHECK (daily_limit BETWEEN 0 AND 20),
 request_daily_limit INTEGER NOT NULL DEFAULT 2 CHECK (request_daily_limit BETWEEN 0 AND 2),
 not_before TIMESTAMP WITH TIME ZONE,
 delegated_owner UUID REFERENCES admin_account(id),
 delegated_owner_version INTEGER,
 provider_failures INTEGER NOT NULL DEFAULT 0,
 provider_retry_after TIMESTAMP WITH TIME ZONE,
 provider_outcome VARCHAR(60) NOT NULL DEFAULT 'NOT_TESTED'
);
CREATE TABLE communication_action (
 id UUID PRIMARY KEY,
 workspace_id UUID NOT NULL REFERENCES team_workspace(id),
 request_id UUID NOT NULL REFERENCES support_request(id),
 client_id UUID NOT NULL REFERENCES client_account(id),
 message_id UUID NOT NULL UNIQUE REFERENCES support_message(id),
 kind VARCHAR(20) NOT NULL CHECK (kind IN ('ACK','CLARIFY','PROGRESS')),
 source_key VARCHAR(160) NOT NULL,
 request_version INTEGER NOT NULL,
 policy_version INTEGER NOT NULL,
 recipient VARCHAR(320) NOT NULL,
 subject VARCHAR(300) NOT NULL,
 payload_hash VARCHAR(64) NOT NULL,
 state VARCHAR(20) NOT NULL DEFAULT 'READY' CHECK (state IN ('READY','ACCEPTED','PORTAL_ONLY','UNCERTAIN','HELD','CANCELLED')),
 dispatch_token UUID,
 provider_id VARCHAR(120),
 last_outcome VARCHAR(60) NOT NULL DEFAULT 'QUEUED',
 version INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 dispatched_at TIMESTAMP WITH TIME ZONE,
 UNIQUE(workspace_id,request_id,kind,source_key)
);
CREATE INDEX communication_pending ON communication_action(workspace_id,state,created_at,id);
CREATE INDEX communication_request ON communication_action(workspace_id,request_id,created_at,id);
CREATE TABLE communication_event (
 id UUID PRIMARY KEY,
 action_id UUID NOT NULL REFERENCES communication_action(id),
 kind VARCHAR(60) NOT NULL,
 actor_owner UUID REFERENCES admin_account(id),
 detail VARCHAR(600),
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
