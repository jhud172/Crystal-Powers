export function getDocksTerms(): string | null {
  const body = (process.env.DOCKS_TERMS_CONTENT ?? "").trim();
  return body.length >= 20 && body.length <= 16_000 ? body : null;
}
