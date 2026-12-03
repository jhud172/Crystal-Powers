CREATE TABLE docks_onboarding_preferences (
    account_id UUID PRIMARY KEY REFERENCES docks_account(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL CHECK (revision > 0),
    activity VARCHAR(80),
    custom_activity VARCHAR(100),
    goal VARCHAR(80),
    custom_goal VARCHAR(160)
);
