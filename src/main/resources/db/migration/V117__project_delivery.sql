-- Shared portal decisions only. Internal support notes and attachment data stay separate.
CREATE TABLE project_delivery_entry (
    request_id UUID NOT NULL REFERENCES support_request(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES client_account(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    submission_key UUID NOT NULL,
    actor_scope VARCHAR(48) NOT NULL,
    action VARCHAR(24) NOT NULL CHECK (action IN (
        'SHARE', 'REVISE', 'FEEDBACK', 'APPROVE', 'REQUEST_CHANGE', 'OFFER_CHANGE',
        'ACCEPT_CHANGE', 'DECLINE_CHANGE', 'WITHDRAW_CHANGE', 'ADD_STEP', 'COMPLETE_STEP',
        'REOPEN_STEP', 'RECEIVE_STEP', 'ASK_AFTERCARE', 'ACK_AFTERCARE')),
    target INTEGER CHECK (target > 0 AND target < revision),
    title VARCHAR(120),
    body VARCHAR(2000),
    preview_url VARCHAR(1000),
    price_pence INTEGER,
    calendar_days INTEGER,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (request_id, client_id, revision),
    UNIQUE (request_id, client_id, submission_key),
    FOREIGN KEY (request_id, client_id, target) REFERENCES project_delivery_entry(request_id, client_id, revision),
    CHECK ((action = 'OFFER_CHANGE' AND price_pence IS NOT NULL AND calendar_days IS NOT NULL)
        OR (action <> 'OFFER_CHANGE' AND price_pence IS NULL AND calendar_days IS NULL))
);
