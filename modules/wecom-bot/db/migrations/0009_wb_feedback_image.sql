-- 反馈截图预览字段。0008 可能已在本地执行过,新增独立迁移保证已有库也能补齐字段。
alter table wecom_bot.wb_feedback add column if not exists image_url text;
alter table wecom_bot.wb_feedback add column if not exists image_preview_data_url text;
alter table wecom_bot.wb_feedback add column if not exists images jsonb not null default '[]'::jsonb;
