import test from "node:test";
import assert from "node:assert/strict";
import { currentDocksWindowsRelease } from "./docks-release.ts";

const version = "1.2.3.0";
const filename = "Crystal-Docks-" + version + "-win-x64-signed.msix";
const github = "https://github.com/jhud172/crystal-docks-downloads/releases/download/v" + version + "/" + filename;
const storage = "https://fixture.supabase.co/storage/v1/object/public/docks-downloads/" + filename;
const env = {
  DOCKS_RELEASE_WINDOWS_X64_VERSION: version,
  DOCKS_RELEASE_WINDOWS_X64_URL: github,
  DOCKS_RELEASE_WINDOWS_X64_SHA256: "AB".repeat(32),
  SUPABASE_URL: "https://fixture.supabase.co",
};

test("publishes only the signed Windows asset from an approved host and path", () => {
  const approved = [github, github.replace("crystal-docks-downloads", "crystal-docks"), storage, storage.replace("fixture", "FIXTURE")];
  for (const asset of approved) {
    assert.deepEqual(currentDocksWindowsRelease({ ...env, DOCKS_RELEASE_WINDOWS_X64_URL: asset }),
      { version, asset, sha256: "ab".repeat(32) });
  }
});

test("withholds unauthorised, normalised, unsigned and incorrect version URLs", () => {
  const invalid = [
    github.replace("https:", "http:"), github.replace("github.com", "github.com:443"),
    github.replace("github.com", "named@github.com"), github.replace("github.com", "github.com.invalid"),
    github.replace("github.com/", "github.com/other/../"), github.replace("github.com", "%67ithub.com"),
    github.replace("downloads", "downloads-other"), github.replace("v1.2.3.0", "v1.2.4.0"),
    github.replace("-signed.msix", "-unsigned.msix"), github + "?download=1", github + "#asset",
    github + "\n", storage.replace("fixture", "different"),
  ];
  for (const asset of invalid) {
    assert.equal(currentDocksWindowsRelease({ ...env, DOCKS_RELEASE_WINDOWS_X64_URL: asset }), undefined);
  }
});

test("withholds incomplete release configuration and invalid versions or checksums", () => {
  assert.equal(currentDocksWindowsRelease({}), undefined);
  for (const configuredVersion of ["0.0.1.0", "01.2.3.0", "65536.0.0.0", "1.2.3.4", version + "\n"]) {
    assert.equal(currentDocksWindowsRelease({ ...env, DOCKS_RELEASE_WINDOWS_X64_VERSION: configuredVersion }), undefined);
  }
  for (const sha of ["", "gg".repeat(32), "ab".repeat(32) + "\n"]) {
    assert.equal(currentDocksWindowsRelease({ ...env, DOCKS_RELEASE_WINDOWS_X64_SHA256: sha }), undefined);
  }
  assert.equal(currentDocksWindowsRelease({
    ...env, SUPABASE_URL: "https://%66ixture.supabase.co", DOCKS_RELEASE_WINDOWS_X64_URL: storage,
  }), undefined);
  assert.equal(currentDocksWindowsRelease({
    ...env, SUPABASE_URL: "https://fixture..supabase.co",
    DOCKS_RELEASE_WINDOWS_X64_URL: storage.replace("fixture.", "fixture.."),
  }), undefined);
});
