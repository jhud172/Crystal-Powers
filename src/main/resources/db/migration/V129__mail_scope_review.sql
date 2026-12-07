-- Permission identifiers only, never tokens or private provider response bodies.
ALTER TABLE support_mail_connection ADD COLUMN scope_review VARCHAR(2048);
