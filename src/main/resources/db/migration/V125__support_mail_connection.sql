CREATE TABLE support_mail_connection (
    workspace_id UUID PRIMARY KEY REFERENCES team_workspace(id) ON DELETE CASCADE,
    app_id VARCHAR(100) NOT NULL,
    mailbox VARCHAR(254) NOT NULL,
    state VARCHAR(24) NOT NULL DEFAULT 'DISCONNECTED' CHECK (state IN ('DISCONNECTED','PENDING','CONNECTED','EXPIRED','NEEDS_REAUTH')),
    private_envelope VARCHAR(65536),
    expires_at TIMESTAMP WITH TIME ZONE,
    next_poll_at TIMESTAMP WITH TIME ZONE,
    poll_count INTEGER NOT NULL DEFAULT 0 CHECK (poll_count >= 0 AND poll_count <= 60),
    last_outcome VARCHAR(48) NOT NULL DEFAULT 'NOT_CONNECTED',
    version INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((state IN ('PENDING','CONNECTED') AND private_envelope IS NOT NULL AND expires_at IS NOT NULL) OR
           (state NOT IN ('PENDING','CONNECTED') AND private_envelope IS NULL))
);
