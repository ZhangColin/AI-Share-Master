import { z } from "zod";
import { createRouter, publicQuery, authedQuery } from "./middleware";
import { findUserByUnionId, upsertUser, updateUserLastSignIn } from "./queries/users";

export const authRouter = createRouter({
  // 登录/注册（统一入口）
  login: publicQuery
    .input(
      z.object({
        unionId: z.string().min(1).max(255),
        name: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      let user = await findUserByUnionId(input.unionId);
      if (!user) {
        const newUser = await upsertUser({
          unionId: input.unionId,
          name: input.name ?? input.unionId,
        });
        if (!newUser) throw new Error("创建用户失败");
        user = newUser;
      }
      await updateUserLastSignIn(input.unionId);
      return { user };
    }),

  // 获取当前登录用户
  me: authedQuery.query(({ ctx }) => {
    return {
      id: ctx.user.id,
      unionId: ctx.user.unionId,
      name: ctx.user.name,
      role: ctx.user.role,
    };
  }),

  // 登出
  logout: authedQuery.mutation(() => {
    return { ok: true };
  }),
});
