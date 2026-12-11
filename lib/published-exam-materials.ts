import { sql } from "drizzle-orm";
import { materials } from "@/db/schema";
import catalog from "@/public/data/materials.json";

const archive = Object.fromEntries(catalog.items.map(({ id, relativePath }) => [id, relativePath]));

export function publishedExamMaterial(id: string, sourcePath?: string) {
  return Object.hasOwn(archive, id) && (sourcePath === undefined || archive[id] === sourcePath);
}

export const publishedExamMaterialFilter = sql`(${materials.id}, ${materials.sourcePath}) IN
  (SELECT key, value FROM json_each(${JSON.stringify(archive)}))`;
