/**
 * 练习二：智能任务管理系统（Node.js + Express + Supabase）
 *
 * 本地运行：npm install && npm start  → http://localhost:3000
 * 数据库：把 supabase.sql 里的 SQL 在 Supabase 的 SQL Editor 里 Run 一次
 * 密钥：在下面的 SUPABASE_URL / SUPABASE_ANON_KEY 处填写，或配置同名环境变量
 */

const express = require('express');
const fs = require('fs');
const path = require('path');

// ==================== 1. 配置区（把这两个值换成你自己的） ====================
// Supabase → Project Settings → API → Project URL
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://你的项目id.supabase.co';
// Supabase → Project Settings → API → anon public key（eyJ 开头的一长串）
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '你的-anon-key';

const app = express();
app.use(express.json());

// ==================== 2. 数据层：有 Supabase 就用云端，没有就落地本地 JSON ====================
const hasSupabase =
  SUPABASE_URL.startsWith('http') &&
  SUPABASE_ANON_KEY.startsWith('eyJ') &&
  !SUPABASE_URL.includes('你的');

let supabase = null;
if (hasSupabase) {
  const { createClient } = require('@supabase/supabase-js');
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  console.log('[数据层] 已连接 Supabase 云端数据库');
} else {
  console.log('[数据层] 未检测到 Supabase 配置，当前使用本地演示存储（数据只存在本机）');
}

// ——— 本地演示存储（仅在没配 Supabase 时启用，方便课前本地跑通） ———
const LOCAL_FILE = path.join(__dirname, '.data', 'tasks.json');

function readLocal() {
  try {
    return JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8'));
  } catch (e) {
    return [];
  }
}

function writeLocal(list) {
  fs.mkdirSync(path.dirname(LOCAL_FILE), { recursive: true });
  fs.writeFileSync(LOCAL_FILE, JSON.stringify(list, null, 2), 'utf8');
}

// ——— 统一的数据操作接口（上层只调这几个函数，不关心底层是谁） ———
const db = {
  async list(priority) {
    if (supabase) {
      let q = supabase.from('tasks').select('*').order('created_at', { ascending: false });
      if (priority) q = q.eq('priority', priority);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    }
    let list = readLocal().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (priority) list = list.filter((t) => t.priority === priority);
    return list;
  },

  async create(title, priority) {
    if (supabase) {
      const { data, error } = await supabase
        .from('tasks')
        .insert([{ title, priority, completed: false }])
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const task = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      title,
      priority,
      completed: false,
      created_at: new Date().toISOString(),
    };
    const list = readLocal();
    list.push(task);
    writeLocal(list);
    return task;
  },

  async update(id, patch) {
    if (supabase) {
      const { data, error } = await supabase
        .from('tasks')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const list = readLocal();
    const item = list.find((t) => t.id === id);
    if (!item) return null;
    Object.assign(item, patch);
    writeLocal(list);
    return item;
  },

  async remove(id) {
    if (supabase) {
      const { error } = await supabase.from('tasks').delete().eq('id', id);
      if (error) throw error;
      return true;
    }
    const list = readLocal().filter((t) => t.id !== id);
    writeLocal(list);
    return true;
  },
};

// ==================== 3. API 接口 ====================
app.get('/api/health', (req, res) => {
  res.json({ ok: true, mode: hasSupabase ? 'supabase' : 'local' });
});

// 查询任务（?priority=high|medium|low 可选）
app.get('/api/tasks', async (req, res) => {
  try {
    const priority = req.query.priority || null;
    const data = await db.list(priority);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 新增任务
app.post('/api/tasks', async (req, res) => {
  try {
    const title = (req.body.title || '').trim();
    const priority = req.body.priority || 'medium';
    if (!title) return res.status(400).json({ error: '任务标题不能为空' });
    if (!['high', 'medium', 'low'].includes(priority)) {
      return res.status(400).json({ error: '优先级只能是 high / medium / low' });
    }
    const data = await db.create(title.slice(0, 120), priority);
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 切换完成状态
app.patch('/api/tasks/:id', async (req, res) => {
  try {
    const patch = {};
    if (typeof req.body.completed === 'boolean') patch.completed = req.body.completed;
    if (typeof req.body.title === 'string') patch.title = req.body.title.trim().slice(0, 120);
    if (['high', 'medium', 'low'].includes(req.body.priority)) patch.priority = req.body.priority;
    if (!Object.keys(patch).length) return res.status(400).json({ error: '没有可更新的字段' });
    const data = await db.update(req.params.id, patch);
    if (!data) return res.status(404).json({ error: '任务不存在' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 删除任务
app.delete('/api/tasks/:id', async (req, res) => {
  try {
    await db.remove(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== 4. 前端页面 ====================
const PAGE = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>智能任务管理系统</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  :root {
    --bg: #f4f6fb;
    --card: #ffffff;
    --text: #1c2430;
    --sub: #6b7684;
    --line: #e6e9f0;
    --brand: #2f6bff;
    --high: #ef4444;
    --medium: #f59e0b;
    --low: #10b981;
  }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    background: radial-gradient(1200px 600px at 50% -10%, #e3ecff 0%, var(--bg) 55%);
    color: var(--text);
    min-height: 100vh;
    padding: 40px 20px 60px;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { width: 100%; max-width: 760px; margin: 0 auto; }
  header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 22px; flex-wrap: wrap; }
  h1 { font-size: 26px; letter-spacing: -0.01em; }
  .subtitle { font-size: 13px; color: var(--sub); margin-top: 6px; }
  .mode {
    font-size: 12px; padding: 5px 11px; border-radius: 999px;
    border: 1px solid var(--line); background: #fff; color: var(--sub);
    display: inline-flex; align-items: center; gap: 6px;
  }
  .mode i { width: 6px; height: 6px; border-radius: 50%; background: #10b981; display: block; }
  .mode.local i { background: #f59e0b; }

  .panel {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 16px;
    box-shadow: 0 8px 30px rgba(28, 36, 48, 0.06);
    padding: 18px;
  }
  .add-row { display: flex; gap: 10px; flex-wrap: wrap; }
  #title {
    flex: 1 1 240px; min-width: 0;
    height: 44px; padding: 0 14px; font-size: 14px;
    border: 1px solid var(--line); border-radius: 10px;
    background: #fbfcfe; color: var(--text); outline: none;
    transition: border-color .15s, box-shadow .15s;
  }
  #title:focus { border-color: #b9ccff; box-shadow: 0 0 0 3px rgba(47,107,255,.10); background: #fff; }
  select#priority {
    height: 44px; padding: 0 30px 0 12px; font-size: 14px; color: var(--text);
    border: 1px solid var(--line); border-radius: 10px; background: #fbfcfe; outline: none; cursor: pointer;
  }
  button.primary {
    height: 44px; padding: 0 22px; font-size: 14px; font-weight: 600;
    color: #fff; background: var(--brand); border: none; border-radius: 10px;
    cursor: pointer; transition: transform .08s, background .15s;
  }
  button.primary:hover { background: #1f59e0; }
  button.primary:active { transform: translateY(1px); }
  button.primary:disabled { opacity: .6; cursor: not-allowed; }

  .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 22px 0 12px; flex-wrap: wrap; }
  .filters { display: flex; gap: 6px; }
  .filters button {
    font-size: 13px; padding: 7px 14px; border-radius: 8px; cursor: pointer;
    border: 1px solid var(--line); background: #fff; color: var(--sub);
    transition: all .15s;
  }
  .filters button:hover { border-color: #cdd5e3; }
  .filters button.active { background: #eef3ff; border-color: #c3d4ff; color: var(--brand); font-weight: 600; }
  .stats { font-size: 12.5px; color: var(--sub); }
  .stats b { color: var(--text); font-weight: 600; }

  ul#list { list-style: none; display: flex; flex-direction: column; gap: 10px; }
  .task {
    display: flex; align-items: center; gap: 12px;
    background: var(--card); border: 1px solid var(--line); border-radius: 12px;
    padding: 14px 16px; transition: box-shadow .15s, border-color .15s, opacity .15s;
  }
  .task:hover { box-shadow: 0 6px 18px rgba(28,36,48,.07); border-color: #d8deea; }
  .task.done { opacity: .62; }
  .check {
    flex: 0 0 auto; width: 22px; height: 22px; border-radius: 50%;
    border: 1.5px solid #cfd7e5; background: #fff; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 12px; transition: all .15s;
  }
  .check:hover { border-color: var(--brand); }
  .check.on { background: var(--brand); border-color: var(--brand); }
  .check.on::before { content: "✓"; }
  .body { flex: 1 1 auto; min-width: 0; }
  .task-title { font-size: 15px; line-height: 1.5; word-break: break-word; }
  .task.done .task-title { text-decoration: line-through; color: var(--sub); }
  .meta { margin-top: 5px; display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: #98a2b3; }
  .pill { padding: 2px 9px; border-radius: 6px; font-size: 11.5px; font-weight: 600; }
  .pill.high { background: #fee7e7; color: var(--high); }
  .pill.medium { background: #fef4e0; color: #b9770e; }
  .pill.low { background: #e5f8f1; color: #0b8f63; }
  .del {
    flex: 0 0 auto; font-size: 12.5px; color: #98a2b3; background: none;
    border: 1px solid transparent; border-radius: 8px; padding: 6px 10px; cursor: pointer;
    transition: all .15s;
  }
  .del:hover { color: var(--high); background: #fff1f1; border-color: #ffd7d7; }
  .empty { text-align: center; padding: 48px 20px; color: var(--sub); font-size: 14px; }
  .empty span { display: block; font-size: 12.5px; margin-top: 8px; color: #a8b1bf; }
  .toast {
    position: fixed; left: 50%; bottom: 32px; transform: translateX(-50%) translateY(10px);
    background: #1c2430; color: #fff; font-size: 13px; padding: 10px 18px; border-radius: 10px;
    opacity: 0; pointer-events: none; transition: all .2s;
  }
  .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
  @media (max-width: 560px) {
    .add-row #title { flex: 1 1 100%; }
    select#priority { flex: 1 1 auto; }
    button.primary { flex: 1 1 auto; }
    h1 { font-size: 22px; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>智能任务管理系统</h1>
      <p class="subtitle">添加任务 · 标记完成 · 按优先级筛选 · 数据云端共享</p>
    </div>
    <div class="mode" id="mode"><i></i><span>连接中…</span></div>
  </header>

  <div class="panel">
    <div class="add-row">
      <input id="title" type="text" placeholder="今天要做什么？输入任务标题后回车或点添加" maxlength="120" />
      <select id="priority">
        <option value="high">高优先级</option>
        <option value="medium" selected>中优先级</option>
        <option value="low">低优先级</option>
      </select>
      <button class="primary" id="addBtn">添加任务</button>
    </div>
  </div>

  <div class="toolbar">
    <div class="filters" id="filters">
      <button data-p="" class="active">全部</button>
      <button data-p="high">高</button>
      <button data-p="medium">中</button>
      <button data-p="low">低</button>
    </div>
    <div class="stats" id="stats"></div>
  </div>

  <ul id="list"></ul>
</div>
<div class="toast" id="toast"></div>

<script>
const PRIORITY_LABEL = { high: '高', medium: '中', low: '低' };
const $ = (s) => document.querySelector(s);
let currentFilter = '';
let allTasks = [];

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 1800);
}

function fmtTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

async function loadMode() {
  try {
    const r = await fetch('/api/health');
    const d = await r.json();
    const el = $('#mode');
    if (d.mode === 'supabase') {
      el.classList.remove('local');
      el.querySelector('span').textContent = '已连接 Supabase 云端';
    } else {
      el.classList.add('local');
      el.querySelector('span').textContent = '本地演示模式（未配置Supabase）';
    }
  } catch (e) {}
}

let lastSig = '';

async function load() {
  const q = currentFilter ? ('?priority=' + currentFilter) : '';
  const res = await fetch('/api/tasks' + q, { cache: 'no-store' });
  const data = await res.json();
  const sig = JSON.stringify(data);
  if (sig === lastSig) return;   // 数据没变就不重绘，避免列表闪动、也避免点击瞬间被替换
  lastSig = sig;
  allTasks = data;
  render();
}

function render() {
  const list = $('#list');
  const total = allTasks.length;
  const done = allTasks.filter(t => t.completed).length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  $('#stats').innerHTML = '共 <b>' + total + '</b> 项 · 已完成 <b>' + done + '</b> 项 · 完成率 <b>' + rate + '%</b>';

  if (!total) {
    list.innerHTML = '<li class="empty">这里还很空' +
      '<span>在上面输入一条任务，它就会出现在这里</span></li>';
    return;
  }

  list.innerHTML = allTasks.map(t => {
    const p = PRIORITY_LABEL[t.priority] || '中';
    return '<li class="task ' + (t.completed ? 'done' : '') + '" data-id="' + t.id + '">' +
      '<button class="check ' + (t.completed ? 'on' : '') + '" data-act="toggle" aria-label="切换完成状态"></button>' +
      '<div class="body">' +
        '<div class="task-title">' + escapeHtml(t.title) + '</div>' +
        '<div class="meta"><span class="pill ' + t.priority + '">' + p + '优先级</span>' +
        '<span>' + fmtTime(t.created_at) + ' 创建</span></div>' +
      '</div>' +
      '<button class="del" data-act="delete">删除</button>' +
    '</li>';
  }).join('');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

async function add() {
  const title = $('#title').value.trim();
  const priority = $('#priority').value;
  if (!title) { $('#title').focus(); return toast('请先输入任务标题'); }
  $('#addBtn').disabled = true;
  try {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, priority }),
    });
    if (!res.ok) throw new Error((await res.json()).error || '添加失败');
    $('#title').value = '';
    toast('已添加');
    await load();
  } catch (e) {
    toast('添加失败：' + e.message);
  } finally {
    $('#addBtn').disabled = false;
  }
}

$('#addBtn').addEventListener('click', add);
$('#title').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

$('#filters').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  document.querySelectorAll('#filters button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  currentFilter = btn.dataset.p;
  lastSig = '';
  load();
});

$('#list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const li = btn.closest('.task');
  const id = li.dataset.id;
  const task = allTasks.find(t => t.id === id);
  if (!task) return;

  if (btn.dataset.act === 'toggle') {
    try {
      await fetch('/api/tasks/' + id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !task.completed }),
      });
      await load();
    } catch (err) { toast('操作失败'); }
  }

  if (btn.dataset.act === 'delete') {
    try {
      await fetch('/api/tasks/' + id, { method: 'DELETE' });
      toast('已删除');
      await load();
    } catch (err) { toast('删除失败'); }
  }
});

// 下拉框里显示的优先级文字
document.querySelectorAll('#priority option').forEach(o => {
  o.textContent = (PRIORITY_LABEL[o.value] || '') + '优先级';
});

loadMode();
load();
setInterval(load, 15000); // 每 15 秒自动同步一次，多人访问时能看到彼此的新增
</script>
</body>
</html>`;

app.get('/', (req, res) => {
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.send(PAGE);
});

// Vercel 函数入口
module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log('智能任务管理系统已启动 → http://localhost:' + PORT);
  });
}
