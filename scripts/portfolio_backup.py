"""Private portfolio backup and verification using PostgreSQL CLI tools and Python's standard library.

Credentials come from PG* / Supabase environment variables, never command arguments or output.
Stop the application while backing up so database rows and immutable media form one recovery point.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from urllib.request import Request, build_opener, HTTPRedirectHandler

CORE_TABLES = ("admin_account", "recovery_code", "password_reset", "project", "project_revision", "project_media", "admin_audit", "flyway_schema_history")
DOCKS_TABLES = (
    "docks_access_key", "docks_access_key_audit", "docks_access_key_device",
    "docks_account", "docks_ai_allowance", "docks_ai_budget",
    "docks_ai_budget_gate", "docks_bug_report", "docks_client_link", "docks_device",
    "docks_device_report", "docks_email_challenge", "docks_email_gate",
    "docks_email_rate", "docks_google_challenge", "docks_google_ticket",
    "docks_feature_policy", "docks_household_invitation", "docks_identity", "docks_onboarding_preferences", "docks_report_consent",
    "docks_report_support_audit", "docks_report_support_grant", "docks_research_consent",
    "docks_research_contribution", "docks_session", "docks_stripe_delivery",
    "docks_subscription_checkout", "docks_subscription_event", "docks_subscription_payment_risk",
    "docks_subscription_seat", "docks_subscription_status", "docks_support_diagnostic_log",
    "docks_trial",
)
COMMERCIAL_TABLES = (
    "automation_control", "automation_job", "automation_attempt", "automation_event",
    "automation_output", "automation_provider_health", "support_agreement", "support_mail_receipt",
    "support_mail_connection", "support_mail_poll", "support_mail_poll_event", "automation_engineering_input",
    "communication_control", "communication_action", "communication_event", "automation_conversation_input",
)
PLATFORM_TABLES = ("platform_account", "platform_product", "platform_membership", "platform_docks_identity")
TABLES = CORE_TABLES + ("project_media_budget", "team_workspace", "team_account", "team_invitation", "team_audit", "team_channel", "team_message", "team_message_attachment", "support_request", "support_message", "support_event", "support_attachment", "billing_payment_request", "client_account", "client_invitation", "client_request", "client_reply", "billing_customer", "billing_intent", "billing_checkout_attempt", "billing_stripe_event", "team_group", "team_group_member", "team_channel_read", "team_mention", "team_role_profile", "team_preferences", "team_channel_preferences", "billing_observation", "billing_provider_payment", "billing_payment_link", "billing_provider_adjustment", "billing_payment_mutex", "billing_invoice_sync", "billing_invoice_allocation", "billing_client_invoice", "billing_refund_request", "assistant_budget") + DOCKS_TABLES + COMMERCIAL_TABLES + PLATFORM_TABLES


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def pg(tool, *args):
    executable = Path(os.environ["PG_BIN"]) / (tool + (".exe" if os.name == "nt" else "")) if "PG_BIN" in os.environ else tool
    result = subprocess.run([str(executable), *args], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(f"{tool} failed. Check database access, CLI version and the target database; no credentials have been printed.")
    return result.stdout


def sql(statement):
    return pg("psql", "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", statement).strip()


def valid_key(key):
    if not re.fullmatch(r"[a-f0-9-]{36}\.jpg", key):
        raise ValueError("Unexpected media key; backup stopped.")
    return key


def remote(path):
    url = os.environ["SUPABASE_URL"]
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url):
        raise ValueError("Use the project's HTTPS Supabase URL.")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    request = Request(url + "/storage/v1/" + path, headers={"Authorization": "Bearer " + key, "apikey": key})
    with build_opener(NoRedirect()).open(request, timeout=30) as response:
        data = response.read(5_000_001)
        if len(data) > 5_000_000:
            raise ValueError("Remote object exceeded the application media limit.")
        return data


def verify(directory):
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    for item in manifest["files"]:
        relative = Path(item["path"])
        if relative.is_absolute() or ".." in relative.parts:
            raise ValueError("Unsafe path in backup manifest.")
        path = directory / relative
        if path.is_symlink() or not path.is_file():
            raise ValueError("A backup file is missing or is a symbolic link.")
        if path.stat().st_size != item["bytes"] or hashlib.sha256(path.read_bytes()).hexdigest() != item["sha256"]:
            raise ValueError("Backup verification failed: a file has changed.")
    print(f"PORTFOLIO_BACKUP_VERIFIED: {len(manifest['files'])} files")
    return manifest


def backup(args):
    if not args.writes_paused:
        raise ValueError("Stop the application, then pass --writes-paused to confirm a consistent recovery point.")
    destination = args.directory.resolve()
    destination.mkdir(parents=True, exist_ok=False)
    (destination / "media").mkdir()
    # Support pre-hub deployments, but never silently omit an unfamiliar business table.
    available = set(json.loads(sql("""
        SELECT COALESCE(json_agg(c.relname), '[]'::json)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
          AND NOT EXISTS (
              SELECT 1 FROM pg_depend d
              WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid
                AND d.refclassid = 'pg_extension'::regclass AND d.deptype = 'e'
          )
        """)))
    if not set(CORE_TABLES).issubset(available):
        raise ValueError("The expected application schema is incomplete; backup stopped.")
    unknown = available - set(TABLES)
    if unknown:
        raise ValueError("New business tables require backup inventory review; no incomplete recovery point will be accepted.")
    selected = [name for name in TABLES if name in available]
    sequences = []
    sequence_columns = [("team_message", "id"), ("billing_observation", "id")]
    if "docks_report_support_audit" in selected and sql("SELECT COUNT(*) FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='docks_report_support_audit' AND column_name='event_order'") == "1":
        sequence_columns.append(("docks_report_support_audit", "event_order"))
    for table, column in sequence_columns:
        if table in selected:
            sequence = sql(f"SELECT pg_get_serial_sequence('public.{table}', '{column}')")
            if not re.fullmatch(r"public\.[a-z0-9_]+", sequence):
                raise ValueError(f"The {table} sequence is missing or unexpected.")
            sequences.append(sequence)
    manifest = {"format": 2, "database": os.environ.get("PGDATABASE", ""), "files": [], "tables": selected, "sequences": sequences, "encryptionKeyIncluded": False}
    dump_args = ["--format=custom", "--file", str(destination / "database.dump")]
    for table in selected:
        dump_args.extend(["--table", "public." + table])
    for sequence in sequences:
        dump_args.extend(["--table", sequence])
    pg("pg_dump", *dump_args)
    rows = json.loads(sql("SELECT COALESCE(json_agg(m), '[]'::json) FROM (SELECT storage_key, bytes FROM project_media ORDER BY storage_key) m"))
    if args.media_provider == "supabase":
        bucket = os.environ.get("SUPABASE_MEDIA_BUCKET", "project-media")
        if not re.fullmatch(r"[a-z0-9-]+", bucket):
            raise ValueError("Invalid bucket name.")
        if json.loads(remote("bucket/" + bucket)).get("public") is not False:
            raise ValueError("The media bucket must be private.")
    for row in rows:
        key = valid_key(row["storage_key"])
        data = (args.media_directory / key).read_bytes() if args.media_provider == "local" else remote("object/authenticated/" + bucket + "/" + key)
        if len(data) != row["bytes"]:
            raise ValueError("Media size differs from database metadata; backup is incomplete.")
        (destination / "media" / key).write_bytes(data)
    for path in [destination / "database.dump", *sorted((destination / "media").iterdir())]:
        manifest["files"].append({"path": path.relative_to(destination).as_posix(), "bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
    if args.media_provider == "local":
        referenced = {row["storage_key"] for row in rows}
        manifest["unreferencedLocalObjects"] = [p.name for p in args.media_directory.glob("*.jpg") if p.name not in referenced]
    (destination / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    verify(destination)


def restore_local(args):
    manifest = verify(args.directory)
    if os.environ.get("PGHOST") != "127.0.0.1" or os.environ.get("PGPORT") not in ("55432", "55447") or not re.fullmatch(r"crystal_restore_[a-z0-9_]+", os.environ.get("PGDATABASE", "")):
        raise ValueError("Automated restore is restricted to an empty crystal_restore_* database on 127.0.0.1:55432 or :55447.")
    if sql("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public'") != "0":
        raise ValueError("Restore target must be empty. Existing data will not be overwritten.")
    if args.media_directory.exists():
        raise ValueError("Restore media directory must not exist.")
    tables = manifest["tables"]
    sequences = manifest["sequences"]
    if not tables or any(table not in TABLES for table in tables) or any(not re.fullmatch(r"public\.[a-z_]+", sequence) for sequence in sequences):
        raise ValueError("Unexpected private restore inventory.")
    pg("pg_restore", "--exit-on-error", "--no-owner", "--no-acl", "--dbname", os.environ["PGDATABASE"], str(args.directory / "database.dump"))
    # --no-acl does not prevent the target owner's default grants from applying.
    # Reinstate the application's browser-role boundary before reporting success.
    restricted_roles = json.loads(sql("SELECT COALESCE(json_agg(rolname ORDER BY rolname),'[]'::json) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')"))
    if any(role not in ("anon", "authenticated", "service_role") for role in restricted_roles):
        raise ValueError("Unexpected browser role.")
    grantees = ",".join(["PUBLIC", *(role for role in restricted_roles if role != "service_role")])
    sql("REVOKE ALL ON TABLE " + ",".join("public." + table for table in tables) + " FROM " + grantees)
    restricted_tables = [table for table in tables if table in DOCKS_TABLES or table in COMMERCIAL_TABLES or table in PLATFORM_TABLES]
    if "service_role" in restricted_roles and restricted_tables:
        sql("REVOKE ALL ON TABLE " + ",".join("public." + table for table in restricted_tables) + " FROM service_role")
    if sequences:
        sql("REVOKE ALL ON SEQUENCE " + ",".join(sequences) + " FROM " + grantees)
        docks_sequences = [sequence for sequence in sequences if sequence.startswith("public.docks_")]
        if "service_role" in restricted_roles and docks_sequences:
            sql("REVOKE ALL ON SEQUENCE " + ",".join(docks_sequences) + " FROM service_role")
    shutil.copytree(args.directory / "media", args.media_directory)
    print("PORTFOLIO_LOCAL_RESTORE_COMPLETE: start the local app with this database, media directory and the separately retained encryption key.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["backup", "verify", "restore-local"])
    parser.add_argument("directory", type=Path)
    parser.add_argument("--writes-paused", action="store_true")
    parser.add_argument("--media-provider", choices=["local", "supabase"], default="local")
    parser.add_argument("--media-directory", type=Path, default=Path(".codex-runtime/media"))
    arguments = parser.parse_args()
    try:
        {"backup": backup, "verify": lambda value: verify(value.directory), "restore-local": restore_local}[arguments.action](arguments)
    except Exception as failure:
        # Remote errors and process diagnostics can contain sensitive request context.
        print(f"BACKUP_OPERATION_FAILED ({type(failure).__name__}). Check configuration and keep any incomplete backup separate; it is not a verified recovery point.")
        raise SystemExit(1)
