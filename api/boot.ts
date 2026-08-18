import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { env } from "./lib/env";
import { registerAuthRoutes } from "./replitAuth";
import { registerDataRoutes } from "./replitData";
import { ensureAppSchema } from "./postgres";

const app = new Hono<{ Bindings: HttpBindings }>();

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));
registerAuthRoutes(app);
registerDataRoutes(app);
app.get("/api/health", async (c) => {
  await ensureAppSchema();
  return c.json({ ok: true, database: "replit-postgresql" });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

export default app;

if (env.isProduction) {
  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  const port = parseInt(process.env.PORT || "3000");
  serve({ fetch: app.fetch, port }, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}
