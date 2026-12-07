type ReleaseEnvironment = Readonly<Record<string, string | undefined>>;

type DocksWindowsRelease = {
  version: string;
  asset: string;
  sha256: string;
};

const versionPattern = /^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.0$/;
const assetPattern = /^https:\/\/([A-Za-z0-9.-]+)(\/[^?#\s]*)$/;

function configuredStorageHost(origin: string) {
  if (!origin || !URL.canParse(origin)) return undefined;
  const parsed = new URL(origin);
  const host = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/([A-Za-z0-9.-]+)(?=[:/?#]|$)/.exec(origin)?.[1]?.toLowerCase();
  if (host !== parsed.hostname.toLowerCase()) return undefined;

  // WHATWG URL parsing accepts some hosts that Java's URI.getHost rejects.
  const labels = host.replace(/\.$/, "").split(".");
  return labels.every(label => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) ? host : undefined;
}

export function validDocksVersion(version: string): boolean {
  const parts = versionPattern.exec(version);
  return Boolean(parts?.[0] === version && parts.slice(1).every(part => Number(part) <= 65535)
    && (parts[1] !== "0" || parts[2] !== "0"));
}

export function currentDocksWindowsRelease(env: ReleaseEnvironment = process.env): DocksWindowsRelease | undefined {
  const version = env.DOCKS_RELEASE_WINDOWS_X64_VERSION ?? "";
  if (!validDocksVersion(version)) return undefined;

  const sha256 = env.DOCKS_RELEASE_WINDOWS_X64_SHA256 ?? "";
  if (!/^[a-fA-F0-9]{64}$/.test(sha256) || sha256.length !== 64) return undefined;

  const asset = env.DOCKS_RELEASE_WINDOWS_X64_URL ?? "";
  const target = assetPattern.exec(asset);
  // Use the raw path so dot segments, encoding, ports and query strings cannot
  // be normalised into an approved installer URL.
  if (target?.[0] !== asset) return undefined;
  const host = target[1].toLowerCase();
  const path = target[2];
  const filename = "Crystal-Docks-" + version + "-win-x64-signed.msix";
  const githubAsset = "/releases/download/v" + version + "/" + filename;
  const github = host === "github.com" && (path === "/jhud172/crystal-docks-downloads" + githubAsset
    || path === "/jhud172/crystal-docks" + githubAsset);
  const storage = host === configuredStorageHost(env.SUPABASE_URL ?? "")
    && path === "/storage/v1/object/public/docks-downloads/" + filename;
  if (!github && !storage) return undefined;
  return { version, asset, sha256: sha256.toLowerCase() };
}
