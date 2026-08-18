import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

let instance: ReturnType<typeof drizzle<typeof fullSchema>>;
const pool = new Pool({ connectionString: env.databaseUrl });

export function getDb() {
  if (!instance) {
    instance = drizzle(pool, { schema: fullSchema });
  }
  return instance;
}
