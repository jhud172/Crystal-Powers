CREATE TABLE platform_account (
    id UUID PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE platform_product (
    product_key VARCHAR(48) PRIMARY KEY
);

CREATE TABLE platform_membership (
    account_id UUID NOT NULL REFERENCES platform_account(id),
    product_key VARCHAR(48) NOT NULL REFERENCES platform_product(product_key),
    enrolled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id, product_key)
);

CREATE TABLE platform_docks_identity (
    docks_account_id UUID PRIMARY KEY REFERENCES docks_account(id) ON DELETE CASCADE,
    account_id UUID NOT NULL UNIQUE,
    product_key VARCHAR(48) NOT NULL DEFAULT 'docks' CHECK (product_key = 'docks'),
    FOREIGN KEY (account_id, product_key) REFERENCES platform_membership(account_id, product_key) ON DELETE CASCADE
);

INSERT INTO platform_product (product_key) VALUES ('docks');

-- Use the stable existing Docks UUID for the initial anchor. No email matching is involved.
INSERT INTO platform_account (id, created_at) SELECT id, created_at FROM docks_account;
INSERT INTO platform_membership (account_id, product_key, enrolled_at)
    SELECT id, 'docks', created_at FROM docks_account;
INSERT INTO platform_docks_identity (docks_account_id, account_id)
    SELECT id, id FROM docks_account;
