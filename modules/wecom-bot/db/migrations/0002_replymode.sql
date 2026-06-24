-- 统一 reply_mode 取值为 command_only | mention_only | silent。
-- 去掉 'all'(回每条=刷屏陷阱),把历史 'mention'→'mention_only'、'all'→'command_only'(安全默认)。
-- 幂等:0001 库已用旧约束建表时,此迁移修正;新库 0001 已是新约束,此处再 drop+add 等价无害。
alter table wecom_bot.wb_group drop constraint if exists ck_wb_group_reply_mode;
update wecom_bot.wb_group set reply_mode = 'mention_only' where reply_mode = 'mention';
update wecom_bot.wb_group set reply_mode = 'command_only' where reply_mode = 'all';
alter table wecom_bot.wb_group
  add constraint ck_wb_group_reply_mode check (reply_mode in ('command_only', 'mention_only', 'silent'));
