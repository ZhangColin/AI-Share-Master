import {
  mysqlTable,
  serial,
  varchar,
  text,
  int,
  double,
  timestamp,
  json,
  mysqlEnum,
} from "drizzle-orm/mysql-core";

/* ═══════════════════════════════════════════════════════════════
   智投助手数据库Schema v2.0 — 多用户版（MySQL持久化存储）
   ═══════════════════════════════════════════════════════════════ */

/** 用户表 */
export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

/** 自选股表（按用户隔离） */
export const watchlist = mysqlTable("watchlist", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(), // 用户标识
  symbol: varchar("symbol", { length: 32 }).notNull(),   // 股票代码如 600000.SH
  name: varchar("name", { length: 255 }).notNull(),       // 股票名称
  addedAt: timestamp("added_at").defaultNow().notNull(),
});

/** 持仓表（按用户隔离） */
export const positions = mysqlTable("positions", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(),
  symbol: varchar("symbol", { length: 32 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  shares: int("shares").notNull().default(0),
  avgCost: double("avg_cost").notNull().default(0),
  addedAt: timestamp("added_at").defaultNow().notNull(),
});

/** 交易记录表（按用户隔离） */
export const trades = mysqlTable("trades", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(),
  symbol: varchar("symbol", { length: 32 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  action: mysqlEnum("action", ["buy", "sell", "add"]).notNull(),
  price: double("price").notNull(),
  shares: int("shares").notNull(),
  amount: double("amount").notNull(),
  pnl: double("pnl").default(0),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

/** AI信号表（按用户隔离） */
export const signals = mysqlTable("signals", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull(),
  symbol: varchar("symbol", { length: 32 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: mysqlEnum("type", ["buy", "sell", "hold", "add_position", "opportunity"]).notNull(),
  triggerPrice: double("trigger_price").notNull(),
  confidence: int("confidence").notNull().default(0),
  reasons: json("reasons").$type<string[]>().default([]),
  result: mysqlEnum("result", ["pending", "success", "fail"]).default("pending"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at"),
});

/** 用户设置表（按用户隔离） */
export const settings = mysqlTable("settings", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  riskLevel: mysqlEnum("risk_level", ["conservative", "moderate", "aggressive"]).default("moderate"),
  minConfidence: int("min_confidence").default(70),
  signalPush: int("signal_push").default(1),
  opportunityAlert: int("opportunity_alert").default(1),
  portfolioChange: int("portfolio_change").default(1),
  priceWarning: int("price_warning").default(0),
  dailySummary: int("daily_summary").default(1),
  refreshInterval: int("refresh_interval").default(30),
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
