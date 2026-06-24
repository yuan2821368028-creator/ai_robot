-- 官方智能机器人(长连接)注册表。租户级,可配多个;每条各自 BotID/Secret 跑独立长连接。
-- 收 = 群里被@(官方回调);与 webhook(发)、解密(读全量)三路互补。secret 为机密,API 掩码返回。
create table if not exists wecom_bot.wb_aibot (
  id         text not null,
  tenant_id  text not null default 'default',
  name       text,
  bot_id     text,                                        -- 企微智能机器人 BotID
  secret     text,                                        -- 机密(API 掩码;掩码占位写入不覆盖)
  ws_url     text not null default 'wss://openws.work.weixin.qq.com',
  enabled    boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (id, tenant_id)
);
create index if not exists ix_wb_aibot_tenant on wecom_bot.wb_aibot (tenant_id, enabled);
