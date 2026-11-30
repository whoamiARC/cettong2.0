import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getDb() {
  if (!env.DB) {
    throw new Error(
      "Cloudflare D1 binding `DB` is unavailable. Start the Worker with the D1 binding configured in vite.config.ts."
    );
  }

  return drizzle(env.DB, { schema });
}
