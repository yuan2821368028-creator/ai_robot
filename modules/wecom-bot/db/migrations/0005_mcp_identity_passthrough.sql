-- MCP server 身份透传开关。为 true 时,Agent 调该 server 用机器人自己的 M2M 服务 token(auth 字段)
-- 认证,并按每条消息带 X-On-Behalf-Of: <发起人 id> 头 → 由对端按那个人的权限/数据范围 enforce。
-- 为 false(默认)= 旧行为:启动时一次性静态连接,共享身份。
alter table wecom_bot.wb_mcp_server
  add column if not exists identity_passthrough boolean not null default false;
