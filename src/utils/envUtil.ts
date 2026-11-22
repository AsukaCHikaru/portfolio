import type { EnvVar } from "../env";

export const getEnvVar = <K extends keyof EnvVar>(key: K): EnvVar[K] => {
  const value = process.env[key];
  if (value === undefined) {
    throw new Error(`Missing env var "${key}" in env/.env.* file`);
  }
  return value;
};
