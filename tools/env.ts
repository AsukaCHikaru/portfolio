// Loads `env/.env.prod` for the prod phase and `env/.env.beta` for everything else.
// Values are written to `process.env` (for SSR) and returned so they can be
// inlined into the client bundle via `define` in build.tsx.
const parseEnv = (text: string) => {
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
  const fileName =
    process.env.PHASE === "prod" ? "env/.env.prod" : "env/.env.beta";
  const entries = parseEnv(await Bun.file(fileName).text());
  Object.assign(process.env, entries);
  return entries;
};
