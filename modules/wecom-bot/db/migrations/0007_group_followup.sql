-- 追问接话:机器人回复后的窗口内,同一人非@消息也自动接。每群开关 + 窗口分钟。
alter table wecom_bot.wb_group add column if not exists followup_enabled boolean not null default false;
alter table wecom_bot.wb_group add column if not exists followup_window_min integer not null default 2;
