BEGIN;
CREATE SCHEMA intake;
REVOKE ALL ON SCHEMA intake FROM PUBLIC;

CREATE TABLE intake.evaluation_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 120),
    email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
    phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{6,14}$'),
    company_or_description text NOT NULL
        CHECK (char_length(btrim(company_or_description)) BETWEEN 1 AND 160),
    email_consent boolean NOT NULL CHECK (email_consent),
    contact_consent boolean NOT NULL DEFAULT false,
    submitted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE intake.evaluation_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON intake.evaluation_requests FROM PUBLIC, axios_runtime;

CREATE FUNCTION intake.record_evaluation(text, text, text, text, boolean, boolean)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
    INSERT INTO intake.evaluation_requests
        (full_name, email, phone, company_or_description, email_consent, contact_consent)
    VALUES ($1, $2, $3, $4, $5, $6);
$$;
REVOKE ALL ON FUNCTION intake.record_evaluation(text, text, text, text, boolean, boolean) FROM PUBLIC;
GRANT USAGE ON SCHEMA intake TO axios_runtime;
GRANT EXECUTE ON FUNCTION intake.record_evaluation(text, text, text, text, boolean, boolean) TO axios_runtime;
COMMIT;
