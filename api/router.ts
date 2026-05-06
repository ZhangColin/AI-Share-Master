import { createRouter, publicQuery } from "./middleware";
import { zhitouRouter } from "./zhitouRouter";
import { authRouter } from "./authRouter";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),

  /* 认证路由 */
  auth: authRouter,

  /* 智投助手核心数据路由 */
  zhitou: zhitouRouter,
});

export type AppRouter = typeof appRouter;
