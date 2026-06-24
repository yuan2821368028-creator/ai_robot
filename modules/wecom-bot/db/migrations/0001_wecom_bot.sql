-- wecom-bot 模块独立 schema。企微群机器人:群注册表 / MCP server 注册与每群授权 / 定时任务 / 运行审计。
-- 平台化约定(同 brand 范本):
--  1) 落到独立 schema `wecom_bot`,模块只在此读写,不跨 schema 直查/外键;
--  2) 引用人(发送者等)用 text(= Logto logto_id 或企微 wxid),不建到 platform_core 的 FK(隔离铁律);
--  3) 每表带 tenant_id 行级隔离列,唯一性/索引带 tenant。
create schema if not exists wecom_bot;

-- 企微群注册表。id = 群会话 conversation_id(本地 DB 解密出的稳定标识)。
create table if not exists wecom_bot.wb_group (
  id            text not null,
  tenant_id     text not null default 'default',
  name          text,
  persona       text,                       -- 该群 Agent 人设/system prompt
  kb_collection text,                        -- 知识库 collection 名(为空=不挂知识库)
  webhook       text,                        -- 企微群机器人 Webhook 回写地址
  reply_mode    text not null default 'command_only',  -- command_only | mention_only | silent
  enabled       boolean not null default true,
  created_at    timestamptz not null default now(),
  primary key (id, tenant_id),
  constraint ck_wb_group_reply_mode check (reply_mode in ('command_only', 'mention_only', 'silent'))
);
create index if not exists ix_wb_group_tenant on wecom_bot.wb_group (tenant_id, enabled);

-- MCP server 注册表。租户级全局,经 wb_group_mcp 授权给各群。
create table if not exists wecom_bot.wb_mcp_server (
  id         text not null,
  tenant_id  text not null default 'default',
  name       text,
  transport  text not null default 'sse',    -- sse | stdio | http
  url        text,                            -- stdio 时可为空(用本地命令);sse/http 时为端点 URL
  auth       text,                            -- 鉴权串(Bearer token 等)
  enabled    boolean not null default true,
  primary key (id, tenant_id),
  constraint ck_wb_mcp_transport check (transport in ('sse', 'stdio', 'http'))
);
create index if not exists ix_wb_mcp_server_tenant on wecom_bot.wb_mcp_server (tenant_id, enabled);

-- 每群 MCP 授权白名单。控制某群 Agent 可用哪些 MCP server。
create table if not exists wecom_bot.wb_group_mcp (
  tenant_id  text not null default 'default',
  group_id   text not null,
  mcp_server text not null,
  primary key (tenant_id, group_id, mcp_server)
);
create index if not exists ix_wb_group_mcp_group on wecom_bot.wb_group_mcp (tenant_id, group_id);

-- 定时任务。type 决定 payload 形状(daily_summary | mcp_query | broadcast)。cron 为 5 段表达式。
create table if not exists wecom_bot.wb_task (
  id         text not null,
  tenant_id  text not null default 'default',
  group_id   text,
  type       text not null,                  -- daily_summary | mcp_query | broadcast
  cron       text,
  payload    jsonb not null default '{}'::jsonb,
  enabled    boolean not null default true,
  primary key (id, tenant_id),
  constraint ck_wb_task_type check (type in ('daily_summary', 'mcp_query', 'broadcast'))
);
create index if not exists ix_wb_task_tenant on wecom_bot.wb_task (tenant_id, enabled);

-- 运行审计:MCP 调用 / 消息发送等留痕。kind 自由约定(mcp_call | send | summary | error ...)。
create table if not exists wecom_bot.wb_run_log (
  id         bigserial primary key,
  tenant_id  text not null default 'default',
  ts         timestamptz not null default now(),
  group_id   text,
  kind       text,
  detail     jsonb
);
create index if not exists ix_wb_run_log_group_ts on wecom_bot.wb_run_log (tenant_id, group_id, ts desc);
