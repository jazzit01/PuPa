-- Run only in the Neon SQL Editor after explicitly choosing an existing staging account.
-- Replace YOUR_REGISTERED_USERNAME; no password/hash/token is involved.
BEGIN;
DO $$
DECLARE
    chosen_username text := 'YOUR_REGISTERED_USERNAME';
    target_id integer;
    old_role text;
BEGIN
    IF current_database() <> 'wson_staging' THEN
        RAISE EXCEPTION 'Refusing a non-staging database';
    END IF;
    SELECT id, role INTO target_id, old_role FROM users
      WHERE lower(username) = lower(chosen_username) AND is_active = true FOR UPDATE;
    IF target_id IS NULL THEN
        RAISE EXCEPTION 'Register/select an existing active staging account first';
    END IF;
    UPDATE users SET role = 'admin', session_version = session_version + 1 WHERE id = target_id;
    INSERT INTO audit_logs (actor_id, action, target_type, target_id, details)
      VALUES (0, 'operator.role', 'user', target_id,
        json_build_object('before', old_role, 'after', 'admin', 'reason', 'Owner-authorized Neon staging SQL Editor bootstrap')::text);
END $$;
COMMIT;
