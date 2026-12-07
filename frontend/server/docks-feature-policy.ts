import catalogue from "../../src/main/resources/docks-features.json";
import { database } from "./database";
import { validDocksVersion } from "./docks-release";

export { validDocksVersion };

if (catalogue.length !== 78 || catalogue.some((feature, index) => feature.id !== index + 1)) {
  throw new Error("The Docks catalogue must contain the ordered IDs 1 through 78.");
}

export async function getDocksFeaturePolicy(version: string) {
  const result = await database().query<{ revision: string; enabled_flags: string; experimental_flags: string }>([
    "SELECT revision, enabled_flags, experimental_flags",
    "FROM public.docks_feature_policy WHERE package_version = $1",
  ].join(" "), [version]);
  const row = result.rows[0];
  const revision = row ? Number(row.revision) : 0;
  if (!Number.isSafeInteger(revision)) throw new Error("Invalid feature policy revision.");
  return {
    version,
    revision,
    features: catalogue.map(({ id, title, group, description, experimental }, index) => ({
      id, title, group, description,
      enabled: row ? row.enabled_flags[index] === "1" : true,
      experimental: row ? row.experimental_flags[index] === "1" : experimental,
    })),
  };
}
