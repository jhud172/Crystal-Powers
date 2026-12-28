-- Each save creates an immutable offer. The support_request row serialises revisions and decisions.
CREATE TABLE project_quote (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES team_workspace(id),
    request_id UUID NOT NULL REFERENCES support_request(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision > 0),
    submission_key UUID NOT NULL,
    created_by VARCHAR(42) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    state VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
        CHECK (state IN ('DRAFT','SUPERSEDED','PUBLISHED','WITHDRAWN','CHANGES_REQUESTED','ACCEPTED')),
    scope VARCHAR(4000) NOT NULL,
    exclusions VARCHAR(2000) NOT NULL,
    milestones VARCHAR(2000) NOT NULL,
    lines_json TEXT NOT NULL,
    one_off_pence BIGINT NOT NULL CHECK (one_off_pence BETWEEN 0 AND 99999999),
    monthly_pence BIGINT NOT NULL CHECK (monthly_pence BETWEEN 0 AND 99999999),
    expires_on DATE NOT NULL,
    published_by UUID REFERENCES admin_account(id),
    published_at TIMESTAMP WITH TIME ZONE,
    client_id UUID REFERENCES client_account(id),
    decided_at TIMESTAMP WITH TIME ZONE,
    feedback VARCHAR(2000) NOT NULL DEFAULT '',
    billing_draft_id UUID UNIQUE REFERENCES billing_payment_request(id),
    UNIQUE (request_id, revision),
    UNIQUE (request_id, submission_key),
    CHECK (one_off_pence + monthly_pence > 0),
    CHECK ((state IN ('DRAFT','SUPERSEDED') AND published_at IS NULL AND published_by IS NULL AND client_id IS NULL)
        OR (state NOT IN ('DRAFT','SUPERSEDED') AND published_at IS NOT NULL AND published_by IS NOT NULL AND client_id IS NOT NULL)),
    CHECK ((state IN ('ACCEPTED','CHANGES_REQUESTED')) = (decided_at IS NOT NULL)),
    CHECK ((state = 'CHANGES_REQUESTED') = (feedback <> '')),
    CHECK (billing_draft_id IS NULL OR state = 'ACCEPTED')
);
CREATE INDEX project_quote_workspace ON project_quote(workspace_id, request_id, revision);
