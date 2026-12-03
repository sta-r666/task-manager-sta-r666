# 练习二 · 智能任务管理系统

Node.js + Express 提供 API，Supabase 存数据，浏览器页面操作。部署到 Vercel 后多人访问数据共享。

## 功能对照（手册第2步的要求）

- 输入框 + 优先级下拉（高/中/低）添加任务
- 列表显示：标题、优先级、完成状态
- 每条任务：完成/未完成切换、删除
- 按优先级筛选：全部 / 高 / 中 / 低
- 中文界面、任务按创建时间倒序、已完成加删除线
- 额外加了：任务总数/已完成/完成率统计，每 15 秒自动同步

## 一、本地先跑起来（不配数据库也能跑）

```bash
npm install
npm start
```

打开 http://localhost:3000 。

此时右上角显示 **"本地演示模式（未配置Supabase）"** —— 数据存在本机 `.data/tasks.json`，用来先把界面和功能点验一遍。这一步能跑通，说明代码没问题，接下来只是把存储换成云端。

## 二、建 Supabase 项目 + 建表

1. https://supabase.com → Sign Up（GitHub 账号可直接登录）
2. New Project：Name 填 `task-manager-你的名字`；Database Password 点 Generate 后**复制保存**；Region 选 **Singapore**
3. 等约 2 分钟创建完成
4. 左侧 **SQL Editor → New query**，把 `supabase.sql` 的全部内容粘进去 → **Run**
5. 看到 `Success. No rows returned` 即成功；左侧 **Table Editor** 里应出现 `tasks` 表，字段为 `id / title / priority / completed / created_at`

> `supabase.sql` 里已经写好了建表 + 索引 + RLS 策略。这份策略允许匿名读写，是**课堂演示专用**，等于"谁拿到网址都能改数据"，别用在真实项目里。

## 三、填密钥

Supabase 左侧齿轮 **Project Settings → API**，复制两项：

- **Project URL**（`https://xxxx.supabase.co`）
- **anon public key**（`eyJ` 开头的一长串）

打开 `server.js` 顶部配置区替换：

```js
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://你的项目id.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '你的-anon-key';
```

保存后重启 `npm start`，右上角应变成 **"已连接 Supabase 云端"**，添加的任务会真实写进云端表。

## 四、推 GitHub + Vercel 上线

```bash
git init
git add .
git commit -m "智能任务管理系统"
git branch -M main
git remote add origin https://github.com/你的用户名/task-manager-你的名字.git
git push -u origin main
```

Vercel → Add New → Project → Import 这个仓库：

- Framework 选 **Other**
- 如果密钥写在代码里，直接 Deploy 即可
- 想更规范（附录A 第1项）：把两个密钥填到 **Environment Variables**（`SUPABASE_URL`、`SUPABASE_ANON_KEY`），代码会自动优先读环境变量

Deploy 等约 2 分钟，得到 `task-manager-xxx.vercel.app`。

**达成标志**：把网址发给同学，两人在不同设备上添加任务，互相都能看到。

## 文件说明

| 文件 | 作用 |
|---|---|
| `server.js` | Express 服务器：4 个 API 接口 + 页面 HTML + 数据层（Supabase / 本地兜底） |
| `supabase.sql` | 建表、索引、RLS 策略 |
| `package.json` | 依赖清单（express、@supabase/supabase-js） |
| `vercel.json` | 所有请求交给 `server.js` |

## API 一览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/tasks?priority=high` | 任务列表，可按 high/medium/low 筛选，按创建时间倒序 |
| POST | `/api/tasks` | 新增，body: `{ title, priority }` |
| PATCH | `/api/tasks/:id` | 更新，body: `{ completed: true }` |
| DELETE | `/api/tasks/:id` | 删除 |
| GET | `/api/health` | 返回当前数据层模式（supabase / local） |

## 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 报错 `row-level security` | 没执行 `supabase.sql` 里的 RLS 策略，或策略没对 `anon` 生效 |
| 添加后刷新就没了 | 还在"本地演示模式"，说明密钥没替换或格式不对（URL 必须以 https 开头，key 必须以 eyJ 开头） |
| Vercel 上线后打不开 / 404 | 检查 `vercel.json` 与 `server.js` 同层；或在 Vercel 后台 Deployments → 查看 Build/Function 日志 |
| 部署后能打开但加任务报错 | 大概率是环境变量没配：Vercel → Settings → Environment Variables 加上两个密钥后 **Redeploy** |
| 中文乱码 | 不要手动改 `Content-Type`，代码里已统一设为 `text/html; charset=utf-8` |
