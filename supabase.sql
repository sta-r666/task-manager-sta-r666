-- 练习二：智能任务管理系统 · 建表 SQL
-- 用法：Supabase 项目 → 左侧 SQL Editor → New query → 粘贴全部 → Run
-- 成功标志："Success. No rows returned"，然后到左侧 Table Editor 能看到 tasks 表

-- 1) 任务表
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  priority    text not null default 'medium' check (priority in ('high','medium','low')),
  completed   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- 2) 索引：按创建时间倒序查询更快（可选，但推荐）
create index if not exists tasks_created_at_idx on public.tasks (created_at desc);

-- 3) 开启行级安全（RLS）
alter table public.tasks enable row level security;

-- 4) 课堂演示用策略：允许匿名（anon key）读写
--    注意：这等于"谁拿到网址都能改数据"，仅适合课堂练习/演示，不要用于真实业务。
drop policy if exists "class_demo_all" on public.tasks;

create policy "class_demo_all"
on public.tasks
for all
to anon
using (true)
with check (true);
