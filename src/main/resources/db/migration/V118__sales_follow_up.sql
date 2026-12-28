-- A request without a row is unreviewed. No inferred classifications or backfill.
CREATE TABLE sales_follow_up (
    request_id UUID PRIMARY KEY REFERENCES support_request(id) ON DELETE CASCADE,
    outcome VARCHAR(20) NOT NULL CHECK (outcome IN ('OPEN','QUALIFIED','WON','LOST','TEST','DUPLICATE','NON_SALES')),
    follow_up_on DATE,
    loss_reason VARCHAR(20),
    version INTEGER NOT NULL CHECK (version > 0),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (follow_up_on IS NULL OR outcome IN ('OPEN','QUALIFIED')),
    CHECK ((outcome = 'LOST' AND loss_reason IS NOT NULL AND loss_reason IN
            ('BUDGET','TIMING','OTHER_PROVIDER','NO_REPLY','NO_LONGER_NEEDED','OTHER'))
        OR (outcome <> 'LOST' AND loss_reason IS NULL))
);
CREATE INDEX sales_follow_up_due ON sales_follow_up(follow_up_on, request_id);
