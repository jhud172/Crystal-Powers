CREATE TABLE support_agreement (
 id UUID PRIMARY KEY,
 request_id UUID NOT NULL REFERENCES support_request(id),
 client_id UUID NOT NULL REFERENCES client_account(id),
 submission_key UUID NOT NULL UNIQUE,
 fingerprint VARCHAR(64) NOT NULL,
 sequence_number INTEGER NOT NULL,
 kind VARCHAR(20) NOT NULL CHECK (kind IN ('SCOPE','DELIVERY')),
 scope_snapshot VARCHAR(6000) NOT NULL,
 scope_hash VARCHAR(64) NOT NULL,
 acceptance_criteria VARCHAR(3000) NOT NULL,
 revision_limit INTEGER NOT NULL CHECK (revision_limit BETWEEN 0 AND 20),
 preview_file_id UUID REFERENCES support_attachment(id),
 state VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN','ACCEPTED','SUPERSEDED')),
 accepted_at TIMESTAMP WITH TIME ZONE,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(request_id,sequence_number)
);
CREATE INDEX support_agreement_request ON support_agreement(request_id,created_at,id);
