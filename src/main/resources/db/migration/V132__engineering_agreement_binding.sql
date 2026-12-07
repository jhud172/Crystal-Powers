ALTER TABLE automation_engineering_input ADD COLUMN scope_agreement_id UUID REFERENCES support_agreement(id);
-- Earlier development snapshots remain retained but cannot run without an exact accepted agreement.
