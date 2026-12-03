CREATE TABLE docks_bug_report (
    account_id UUID NOT NULL REFERENCES docks_account(id) ON DELETE CASCADE,
    request_id UUID NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    payload VARCHAR(4096) NOT NULL,
    PRIMARY KEY (account_id, request_id)
);

CREATE INDEX docks_bug_report_account_time ON docks_bug_report(account_id, received_at);
CREATE INDEX docks_bug_report_retention ON docks_bug_report(received_at);
