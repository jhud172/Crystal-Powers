CREATE TABLE support_mail_receipt (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES team_workspace(id) ON DELETE CASCADE,
    provider VARCHAR(24) NOT NULL,
    mailbox VARCHAR(254) NOT NULL,
    provider_message_id VARCHAR(255) NOT NULL,
    fingerprint VARCHAR(64) NOT NULL,
    sender_address VARCHAR(254) NOT NULL,
    subject VARCHAR(300) NOT NULL,
    plain_body VARCHAR(6000) NOT NULL,
    provider_thread_id VARCHAR(255),
    rfc_message_id VARCHAR(512),
    in_reply_to VARCHAR(512),
    has_attachments BOOLEAN NOT NULL DEFAULT FALSE,
    state VARCHAR(24) NOT NULL DEFAULT 'QUARANTINED' CHECK (state IN ('QUARANTINED','REVIEWED','REJECTED')),
    reason VARCHAR(48) NOT NULL DEFAULT 'REVIEW_REQUIRED',
    request_id UUID REFERENCES support_request(id) ON DELETE CASCADE,
    reviewed_owner_id UUID REFERENCES admin_account(id) ON DELETE SET NULL,
    reviewed_team_id UUID REFERENCES team_account(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    version INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (workspace_id, provider, mailbox, provider_message_id),
    CHECK ((state = 'REVIEWED' AND request_id IS NOT NULL AND reviewed_at IS NOT NULL) OR (state <> 'REVIEWED' AND request_id IS NULL))
);
CREATE INDEX support_mail_queue ON support_mail_receipt(workspace_id, state, created_at, id);
CREATE INDEX support_mail_request ON support_mail_receipt(request_id, state, created_at, id);
