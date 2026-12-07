import assert from "node:assert/strict";

const spring = "http://127.0.0.1:18084";
const next = "http://127.0.0.1:18085";
const paths = [
  ["/api/projects", 200],
  ["/api/projects/public-fixture", 200],
  ["/api/projects/draft-fixture", 404],
  ["/api/projects/archived-fixture", 404],
  ["/api/projects/unknown-fixture", 404],
  ["/api/media/00000000-0000-4000-8000-000000000201", 200],
  ["/api/media/00000000-0000-4000-8000-000000000202", 404],
  ["/api/media/invalid-id", 400],
  ["/api/docks/releases/windows-x64", 200],
  ["/api/docks/releases/windows-x64/1.2.3.0/download", 302],
  ["/api/docks/releases/windows-x64/1.2.4.0/download", 404],
  ["/api/docks/releases/windows-x64/1.2.3.0/features", 200],
  ["/api/docks/releases/windows-x64/1.2.4.0/features", 200],
  ["/api/docks/releases/windows-x64/invalid/features", 400],
  ["/api/site/docks-terms", 404],
  ["/api/health", 200],
  ["/api/docks/reports", 401],
  ["/api/docks/releases/windows-x64", 401, "HEAD"],
  ["/api/docks/releases/windows-x64", 403, "POST"],
  ["/api/client/auth/product-link", 401],
];
let passed = 0;
const failures = [];
async function verify(name, action) {
  try { await action(); passed++; }
  catch (error) { failures.push(name + ": " + error.message); }
}
for (const [path, code, method = "GET"] of paths) {
  await verify(method + " " + path, async () => {
    const options = { method, redirect: "manual", signal: AbortSignal.timeout(10_000) };
    const [old, current] = await Promise.all([fetch(spring + path, options), fetch(next + path, options)]);
    assert.equal(old.status, code, "Spring status");
    assert.equal(current.status, code, "Next status");
    for (const name of ["cache-control", "content-disposition", "location"]) {
      assert.equal(current.headers.get(name), old.headers.get(name), name);
    }
    if (method === "HEAD") return;
    if (old.headers.get("content-type")?.includes("application/json")) {
      const [previous, migrated] = await Promise.all([old.json(), current.json()]);
      assert.deepEqual(migrated, previous);
      if (path === "/api/projects") {
        assert.equal(migrated.length, 1);
        assert.equal(migrated[0].slug, "public-fixture");
        assert.equal(migrated[0].content.title, "Fixture title");
        assert.equal("unusedPrivateField" in migrated[0].content, false);
      }
    } else {
      const [previous, migrated] = await Promise.all([old.arrayBuffer(), current.arrayBuffer()]);
      assert.deepEqual(new Uint8Array(migrated), new Uint8Array(previous));
    }
  });
}
for (const [path, code] of [
  ["/", 200], ["/projects/docks", 200], ["/docks/reports", 200],
  ["/account/dashboard/billing", 200], ["/account/dashboard/account", 200],
  ["/account/dashboard/unknown", 404], ["/portfolio/public-fixture", 200],
  ["/portfolio/draft-fixture", 404], ["/portfolio/archived-fixture", 404],
  ["/privacy", 404], ["/unknown-fixture", 404],
]) {
  await verify(path, async () => {
    const response = await fetch(next + path, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    assert.equal(response.status, code);
    assert.match(response.headers.get("x-robots-tag") ?? "", /noindex/);
    const body = await response.text();
    if (path === "/portfolio/public-fixture") assert.match(body, /<title>Fixture title/);
  });
}
for (const [from, to] of [
  ["/home.html", "/"], ["/about.html", "/about"], ["/services.html", "/services"],
  ["/portfolio.html", "/portfolio"], ["/support.html", "/support"], ["/contact.html", "/contact"],
]) {
  await verify(from, async () => {
    const response = await fetch(next + from + "?source=legacy", { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), to + "?source=legacy");
  });
}
console.log(JSON.stringify({ passed, failed: failures.length, failures }, null, 2));
if (failures.length) process.exitCode = 1;
