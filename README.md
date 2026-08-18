# 智投助手 — 智能股票跟踪与AI信号分析系统

一款面向个人投资者的 A 股跟踪分析工具，融合多策略AI分析引擎，提供实时行情、持仓管理、AI信号追踪、策略验证等功能。数据使用 Replit PostgreSQL 云端持久化，多端同步。

---

## 功能特性

### AI分析引擎
- **波段分析**：基于RSI/MACD的波段交易策略
- **Claude策略**：六大因子加权 + 三套AI切换方案 + 仓位系数
- **Gemini策略**：多时间窗口分析引擎
- **多策略加权**：任一策略置信度达标即展示信号

### 每日报告
- 每日16点后自动对自选股进行AI分析
- 支持时间段批量补跑
- 按日期查看历史报告

### 策略跟踪验证
- 发起跟踪 → AI三策略分析 → 5个交易日到期
- 获取实际价格，逐条判定策略命中/未命中
- 按策略维度统计命中率

### 持仓管理
- 买入/补仓/卖出完整交易记录
- 实时盈亏计算与走势图表
- 持仓AI分析

### 其他功能
- 自选股管理（含搜索添加）
- 市场洞察（四大指数 + 行业板块）
- 实时行情推送
- 云端数据同步（Replit PostgreSQL）
- 管理员页脚编辑

---

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端框架 | React 19 + TypeScript |
| 路由 | React Router 7 |
| 样式 | Tailwind CSS 3 |
| 组件库 | shadcn/ui |
| 动画 | Framer Motion |
| 图表 | Recharts |
| 状态管理 | Zustand |
| 本地数据库 | Dexie (IndexedDB) |
| 云端数据库 | Replit PostgreSQL |
| 构建工具 | Vite 7 |

---

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

Replit 会自动提供 PostgreSQL 数据库连接和会话密钥，无需配置 Supabase：

```env
DATABASE_URL=provided_by_replit
SESSION_SECRET=provided_by_replit
```

### 3. 启动开发服务器

```bash
npm run dev
```

### 4. 构建生产版本

```bash
npm run build
```

---

## 项目结构

```
├── src/
│   ├── components/        # UI组件（Navbar, Footer, Sidebar, Layout等）
│   ├── pages/             # 页面
│   │   ├── Dashboard.tsx      # 首页仪表盘
│   │   ├── Watchlist.tsx      # 自选股管理
│   │   ├── Portfolio.tsx      # 持仓管理
│   │   ├── Signals.tsx        # AI信号中心
│   │   ├── StockDetail.tsx    # 股票详情
│   │   ├── Market.tsx         # 市场洞察
│   │   ├── StrategyTracker.tsx # 策略跟踪验证
│   │   ├── Settings.tsx       # 系统设置
│   │   └── Login.tsx          # 登录页
│   ├── lib/               # 工具库
│   │   ├── db.ts              # Dexie本地数据库 + 云端同步
│   │   ├── db-types.ts        # 类型定义
│   │   ├── auth.ts             # Replit PostgreSQL认证客户端
│   │   ├── strategyTracking.ts # 策略跟踪工具函数
│   │   ├── bandAnalysis.ts    # 波段分析
│   │   ├── claudeStrategy.ts  # Claude策略
│   │   ├── geminiStrategy.ts  # Gemini策略
│   │   └── technicalAnalysis.ts # 技术指标计算
│   ├── hooks/             # 自定义Hook
│   ├── store/             # Zustand状态管理
│   ├── data/              # 静态数据
│   └── services/          # API服务（行情数据）
├── public/                # 静态资源
├── dist/                  # 构建输出
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

---

## 数据库表（云端）

应用首次启动时会自动创建以下 Replit PostgreSQL 数据表：

- `app_users`：邮箱、密码哈希和用户基本信息
- `app_sessions`：服务端会话
- `app_user_data`：用户全部数据的 JSONB 文档

---

## 版本历史

| 版本 | 日期 | 主要更新 |
|------|------|---------|
| v5.0 | 2026-05-03 | 策略跟踪验证 + 页脚管理 + 手机端优化 |
| v4.0 | 2026-04-28 | 每日报告补跑 + AI信号持久化 |
| v3.0 | 2025-07-15 | Claude策略重构 + 六维因子 + 三套切换方案 |

---

## 免责声明

本应用仅供学习交流，不构成投资建议。股市有风险，投资需谨慎。

---

## License

MIT
