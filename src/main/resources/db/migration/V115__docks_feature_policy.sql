CREATE TABLE docks_feature_policy (
    package_version VARCHAR(23) PRIMARY KEY,
    revision BIGINT NOT NULL,
    enabled_flags VARCHAR(78) NOT NULL,
    experimental_flags VARCHAR(78) NOT NULL
);
