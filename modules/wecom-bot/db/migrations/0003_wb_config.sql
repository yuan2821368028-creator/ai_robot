-- wecom-bot 模块运行设置(租户级 KV)。一行一个设置 key,value 用 jsonb 存(string/number/boolean 等)。
-- 由 core.getSettings/updateSettings 经 src/core/settings.ts 读写;运行时(Poller/Agent/LLM)按需覆盖 env 默认值。
-- 机密字段(llm_api_key/wecom_key/web_search_key)同样落库,GET 时由应用层掩码,不在此约束。
-- 平台化约定:落 wecom_bot schema、每行带 tenant_id 行级隔离、主键含 tenant。幂等。
create table if not exists wecom_bot.wb_config (
  tenant_id text not null default 'default',
  key       text not null,
  value     jsonb,
  primary key (tenant_id, key)
);
create index if not exists ix_wb_config_tenant on wecom_bot.wb_config (tenant_id);
