-- 群的智能机器人 chatid(与解密 conversation_id 不同的另一标识)。
-- 智能机器人长连接回调按 chatid 标识群;解密轮询按 id(=conversation_id)标识群。
-- 多群时 aibot 路径按 chatid 匹配群(取人设/Webhook/MCP 授权),单群可留空走兜底。
alter table wecom_bot.wb_group add column if not exists chatid text;
create index if not exists ix_wb_group_chatid on wecom_bot.wb_group (tenant_id, chatid);
