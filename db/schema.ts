import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";

/* ═══════════════════════════════════════════════════════════════
   智投助手数据库Schema v3.0 — Replit PostgreSQL
   ═══════════════════════════════════════════════════════════════ */

/** 用户表 */
const roleEnum = pgEnum("role", ["user", "admin"]);
const tradeActionEnum = pgEnum("trade_action", ["buy", "sell", "add"]);
const signalTypeEnum = pgEnum("signal_type", ["buy", "sell", "hold", "add_position", "opportunity"]);
const signalResultEnum = pgEnum("signal_result", ["pending", "success", "fail"]);
const riskLevelEnum = pgEnum("risk_level", ["conservative", "moderate", "aggressive"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: roleEnum("role").default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

/** 自选股表（按用户隔离） */
export const watchlist = pgTable("watchlist", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(), // 用户标识
  symbol: varchar("symbol", { length: 32 }).notNull(),   // 股票代码如 600000.SH
  name: varchar("name", { length: 255 }).notNull(),       // 股票名称
  addedAt: timestamp("added_at").defaultNow().notNull(),
});

/** 持仓表（按用户隔离） */
export const positions = pgTable("positions", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(),
  symbol: varchar("symbol", { length: 32 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  shares: integer("shares").notNull().default(0),
  avgCost: doublePrecision("avg_cost").notNull().default(0),
  addedAt: timestamp("added_at").defaultNow().notNull(),
});

/** 交易记录表（按用户隔离） */
export const trades = pgTable("trades", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(),
  symbol: varchar("symbol", { length: 32 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  action: tradeActionEnum("action").notNull(),
  price: doublePrecision("price").notNull(),
  shares: integer("shares").notNull(),
  amount: doublePrecision("amount").notNull(),
  pnl: doublePrecision("pnl").default(0),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

/** AI信号表（按用户隔离） */
export const signals = pgTable("signals", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(),
  symbol: varchar("symbol", { length: 32 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: signalTypeEnum("type").notNull(),
  triggerPrice: doublePrecision("trigger_price").notNull(),
  confidence: integer("confidence").notNull().default(0),
  reasons: jsonb("reasons").$type<string[]>().default([]),
  result: signalResultEnum("result").default("pending"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at"),
});

/** 用户设置表（按用户隔离） */
export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  riskLevel: riskLevelEnum("risk_level").default("moderate"),
  minConfidence: integer("min_confidence").default(70),
  signalPush: integer("signal_push").default(1),
  opportunityAlert: integer("opportunity_alert").default(1),
  portfolioChange: integer("portfolio_change").default(1),
  priceWarning: integer("price_warning").default(0),
  dailySummary: integer("daily_summary").default(1),
  refreshInterval: integer("refresh_interval").default(30),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/* ═══ Type exports for tRPC ═══ */
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export type WatchlistItem = typeof watchlist.$inferSelect;
export type InsertWatchlistItem = typeof watchlist.$inferInsert;

export type Position = typeof positions.$inferSelect;
export type InsertPosition = typeof positions.$inferInsert;

export type TradeRecord = typeof trades.$inferSelect;
export type InsertTradeRecord = typeof trades.$inferInsert;

export type SignalRecord = typeof signals.$inferSelect;
export type InsertSignalRecord = typeof signals.$inferInsert;

export type UserSettings = typeof settings.$inferSelect;
export type InsertUserSettings = typeof settings.$inferInsert;
