CREATE TABLE support_mail_poll (
    workspace_id UUID PRIMARY KEY REFERENCES support_mail_connection(workspace_id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    mode VARCHAR(24) NOT NULL CHECK (mode IN ('OWNED_TEST','CORRESPONDENCE')),
    source_reference VARCHAR(300),
    not_before TIMESTAMP WITH TIME ZONE NOT NULL,
    state VARCHAR(24) NOT NULL DEFAULT 'PAUSED' CHECK (state IN ('PAUSED','READY','RUNNING','IDLE','WAITING_REVIEW','OWNED_DONE')),
    page_cursor VARCHAR(2048),
    next_cursor VARCHAR(2048),
    page_ids VARCHAR(8192),
    page_index INTEGER NOT NULL DEFAULT 0 CHECK (page_index >= 0 AND page_index <= 20),
    pages_scanned INTEGER NOT NULL DEFAULT 0,
    lease_token UUID,
    lease_until TIMESTAMP WITH TIME ZONE,
    next_run_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    received_count INTEGER NOT NULL DEFAULT 0,
    ignored_count INTEGER NOT NULL DEFAULT 0,
    last_outcome VARCHAR(48) NOT NULL DEFAULT 'NOT_STARTED',
    version INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (state <> 'RUNNING' OR (lease_token IS NOT NULL AND lease_until IS NOT NULL)),
    CHECK (mode <> 'OWNED_TEST' OR source_reference IS NOT NULL)
);
CREATE INDEX support_mail_thread_match ON support_mail_receipt(workspace_id,provider_thread_id,state);
CREATE INDEX support_mail_parent_match ON support_mail_receipt(workspace_id,rfc_message_id,state);
CREATE TABLE support_mail_poll_event (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES support_mail_poll(workspace_id) ON DELETE CASCADE,
    checkpoint_version INTEGER NOT NULL,
    kind VARCHAR(48) NOT NULL,
    owner_id UUID REFERENCES admin_account(id) ON DELETE SET NULL,
    provider_message_id VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(workspace_id,checkpoint_version)
);
