"""Synthetic temporary Git repositories only; no databases or existing history mutation."""
import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("migration_history_guard", Path(__file__).with_name("verify-next-migration-history.py"))
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


class MigrationHistoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.run_git("init", "--quiet")
        self.write("src/main/resources/db/migration/V1__initial.sql", "CREATE TABLE owned(id INTEGER);\n")
        self.write("src/main/resources/db/migration/V87__docks.sql", "CREATE TABLE docks_owned(id INTEGER);\n")
        self.write("src/main/java/db/migration/V115__protect.java", "class V115__protect {}\n")
        self.run_git("add", ".")
        self.run_git("-c", "user.name=Owned fixture", "-c", "user.email=owned@example.invalid", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Owned baseline")
        self.baseline = self.run_git("rev-parse", "HEAD").strip()

    def run_git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.root), *args], stderr=subprocess.PIPE, text=True)

    def write(self, relative, value):
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(value.encode("utf-8"))
        return path

    def verify(self):
        return guard.verify(self.root, self.baseline)

    def test_released_history_and_safe_addition_pass_without_writes(self):
        self.write("src/main/resources/db/migration/V116__automation.sql", "CREATE TABLE automation_owned(id INTEGER);\n")
        before = self.run_git("status", "--porcelain")
        report = self.verify()
        self.assertEqual("PASS", report["status"])
        self.assertEqual(4, report["currentMigrationCount"])
        self.assertEqual(before, self.run_git("status", "--porcelain"))

    def test_sql_and_java_duplicate_version_fails(self):
        self.write("src/main/java/db/migration/V87__protect_conversation.java", "class V87__protect_conversation {}\n")
        report = self.verify()
        self.assertIn("DUPLICATE_VERSIONS", report["errors"])
        self.assertEqual(2, len(report["duplicateVersions"]["87"]))

    def test_flyway_equivalent_numeric_versions_collide(self):
        self.write("src/main/resources/db/migration/V087_0__duplicate.sql", "SELECT 1;\n")
        self.assertIn("87", self.verify()["duplicateVersions"])

    def test_released_content_edit_and_deletion_fail(self):
        self.write("src/main/resources/db/migration/V1__initial.sql", "DROP TABLE owned;\n")
        (self.root / "src/main/resources/db/migration/V87__docks.sql").unlink()
        report = self.verify()
        self.assertIn("RELEASED_MIGRATIONS_CHANGED", report["errors"])
        self.assertIn("RELEASED_MIGRATIONS_MISSING", report["errors"])

    def test_line_ending_only_change_is_accepted(self):
        self.write("src/main/resources/db/migration/V1__initial.sql", "CREATE TABLE owned(id INTEGER);\r\n")
        self.assertEqual("PASS", self.verify()["status"])

    def test_filling_old_version_gap_fails_without_duplicate(self):
        self.write("src/main/resources/db/migration/V66__automation.sql", "SELECT 1;\n")
        report = self.verify()
        self.assertEqual({}, report["duplicateVersions"])
        self.assertIn("ADDITIONS_BELOW_RELEASED_CEILING", report["errors"])

    def test_symbolic_ref_and_unexpected_file_fail_closed(self):
        with self.assertRaisesRegex(ValueError, "IMMUTABLE_BASELINE_REQUIRED"):
            guard.verify(self.root, "main")
        self.write("src/main/resources/db/migration/readme.sql", "SELECT 1;\n")
        with self.assertRaisesRegex(ValueError, "INVALID_MIGRATION_NAME"):
            self.verify()


if __name__ == "__main__":
    unittest.main()
