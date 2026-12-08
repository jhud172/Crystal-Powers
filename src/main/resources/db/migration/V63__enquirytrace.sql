CREATE TABLE enquirytrace_signup (
    token_hash VARCHAR(64) PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    display_name VARCHAR(170) NOT NULL,
    workspace_id UUID NOT NULL REFERENCES team_workspace(id),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE enquirytrace_order (
    account_id UUID NOT NULL REFERENCES client_account(id),
    bill_id UUID PRIMARY KEY REFERENCES billing_intent(bill_id),
    ordered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX enquirytrace_order_account ON enquirytrace_order(account_id,ordered_at);

CREATE TABLE enquirytrace_site (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES client_account(id),
    fixture VARCHAR(48) NOT NULL,
    verified_fixture VARCHAR(48) UNIQUE,
    challenge VARCHAR(36) NOT NULL,
    authorised_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verified_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(20) NOT NULL DEFAULT 'UNVERIFIED',
    next_check TIMESTAMP WITH TIME ZONE,
    lease UUID,
    UNIQUE (account_id)
);

CREATE TABLE enquirytrace_incident (
    id UUID PRIMARY KEY,
    site_id UUID NOT NULL REFERENCES enquirytrace_site(id),
    opened_at TIMESTAMP WITH TIME ZONE NOT NULL,
    recovered_at TIMESTAMP WITH TIME ZONE,
    seen_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX enquirytrace_due ON enquirytrace_site(next_check);
CREATE INDEX enquirytrace_incident_site ON enquirytrace_incident(site_id, opened_at);

ALTER TABLE billing_payment_request ADD COLUMN service_category VARCHAR(20) NOT NULL DEFAULT 'GENERAL'
    CHECK (service_category IN ('GENERAL','ADD_ON','AFTERCARE','PRODUCT'));
