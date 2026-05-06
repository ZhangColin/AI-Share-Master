import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";

import {
  findAllWatchlist,
  findWatchlistBySymbol,
  createWatchlistItem,
  deleteWatchlistBySymbol,
} from "./queries/watchlistQueries";

import {
  findAllPositions,
  findPositionBySymbol,
  createPosition,
  updatePosition,
  deletePositionBySymbol,
} from "./queries/positionQueries";

import {
  findAllTrades,
  findTradesBySymbol,
  createTrade,
} from "./queries/tradeQueries";

import {
  findAllSignals,
  resolveSignal,
  createSignal,
} from "./queries/signalQueries";

import {
  findSettings,
  updateSettings,
  resetSettings,
  resetAllData,
} from "./queries/settingsQueries";

export const zhitouRouter = createRouter({
  /* ─── 自选股 ─── */
  watchlist: createRouter({
    list: authedQuery.query(({ ctx }) => findAllWatchlist(ctx.user.unionId)),

    get: authedQuery
      .input(z.object({ symbol: z.string() }))
      .query(({ ctx, input }) => findWatchlistBySymbol(ctx.user.unionId, input.symbol)),

    add: authedQuery
      .input(z.object({
        symbol: z.string(),
        name: z.string(),
      }))
      .mutation(({ ctx, input }) =>
        createWatchlistItem({ ...input, unionId: ctx.user.unionId })
      ),

    remove: authedQuery
      .input(z.object({ symbol: z.string() }))
      .mutation(({ ctx, input }) => deleteWatchlistBySymbol(ctx.user.unionId, input.symbol)),
  }),

  /* ─── 持仓 ─── */
  position: createRouter({
    list: authedQuery.query(({ ctx }) => findAllPositions(ctx.user.unionId)),

    get: authedQuery
      .input(z.object({ symbol: z.string() }))
      .query(({ ctx, input }) => findPositionBySymbol(ctx.user.unionId, input.symbol)),

    add: authedQuery
      .input(z.object({
        symbol: z.string(),
        name: z.string(),
        shares: z.number().int().positive(),
        avgCost: z.number().positive(),
      }))
      .mutation(({ ctx, input }) =>
        createPosition({ ...input, unionId: ctx.user.unionId })
      ),

    update: authedQuery
      .input(z.object({
        symbol: z.string(),
        shares: z.number().int(),
        avgCost: z.number().positive(),
      }))
      .mutation(({ ctx, input }) =>
        updatePosition(ctx.user.unionId, input.symbol, input.shares, input.avgCost)
      ),

    remove: authedQuery
      .input(z.object({ symbol: z.string() }))
      .mutation(({ ctx, input }) => deletePositionBySymbol(ctx.user.unionId, input.symbol)),
  }),

  /* ─── 交易记录 ─── */
  trade: createRouter({
    list: authedQuery.query(({ ctx }) => findAllTrades(ctx.user.unionId)),

    listBySymbol: authedQuery
      .input(z.object({ symbol: z.string() }))
      .query(({ ctx, input }) => findTradesBySymbol(ctx.user.unionId, input.symbol)),

    add: authedQuery
      .input(z.object({
        symbol: z.string(),
        name: z.string(),
        action: z.enum(["buy", "sell", "add"]),
        price: z.number().positive(),
        shares: z.number().int().positive(),
        amount: z.number().positive(),
        pnl: z.number().optional(),
      }))
      .mutation(({ ctx, input }) =>
        createTrade({ ...input, unionId: ctx.user.unionId })
      ),
  }),

  /* ─── AI信号 ─── */
  signal: createRouter({
    list: authedQuery.query(({ ctx }) => findAllSignals(ctx.user.unionId)),

    add: authedQuery
      .input(z.object({
        symbol: z.string(),
        name: z.string(),
        type: z.enum(["buy", "sell", "hold", "add_position", "opportunity"]),
        triggerPrice: z.number().positive(),
        confidence: z.number().int().min(0).max(100),
        reasons: z.array(z.string()).default([]),
      }))
      .mutation(({ ctx, input }) =>
        createSignal({ ...input, unionId: ctx.user.unionId })
      ),

    resolve: authedQuery
      .input(z.object({
        id: z.number(),
        result: z.enum(["success", "fail"]),
      }))
      .mutation(({ input }) => resolveSignal(input.id, input.result)),
  }),

  /* ─── 设置 ─── */
  setting: createRouter({
    get: authedQuery.query(({ ctx }) => findSettings(ctx.user.unionId)),

    update: authedQuery
      .input(z.object({
        riskLevel: z.enum(["conservative", "moderate", "aggressive"]).optional(),
        minConfidence: z.number().int().min(0).max(100).optional(),
        signalPush: z.number().int().optional(),
        opportunityAlert: z.number().int().optional(),
        portfolioChange: z.number().int().optional(),
        priceWarning: z.number().int().optional(),
        dailySummary: z.number().int().optional(),
        refreshInterval: z.number().int().positive().optional(),
      }))
      .mutation(({ ctx, input }) => updateSettings(ctx.user.unionId, input)),

    reset: authedQuery.mutation(({ ctx }) => resetSettings(ctx.user.unionId)),
  }),

  /* ─── 数据管理 ─── */
  admin: createRouter({
    resetAll: authedQuery.mutation(({ ctx }) => resetAllData(ctx.user.unionId)),
  }),
});
