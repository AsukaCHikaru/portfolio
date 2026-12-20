// Loads `env/.env.<PHASE>` (e.g. `env/.env.dev`, `env/.env.prod`), falling
// back to `dev` when PHASE is unset.
// Values are written to `process.env` (for SSR) and returned so they can be
// inlined into the client bundle via `define` in build.tsx.
export const parseEnv = (text: string) => {
  const entries: Record<string, string> = {};
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    const value = line
      .slice(separatorIndex + 1)
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2");
    entries[key] = value;
  }
  return entries;
};

export const loadEnv = async () => {
  const phase = process.env.PHASE || "dev";
  const fileName = `env/.env.${phase}`;
  const entries = parseEnv(await Bun.file(fileName).text());
  Object.assign(process.env, entries);
  return entries;
};
