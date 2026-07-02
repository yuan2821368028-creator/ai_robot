-- 群内反馈收集:bug / 优化建议。第一版只负责收集与列表展示,不做工单状态流转。
create table if not exists wecom_bot.wb_feedback (
  id            text not null,
  tenant_id     text not null default 'default',
  group_id      text not null,
  group_name    text,
  reporter_id   text not null,
  reporter_name text,
  type          text not null,
  raw_content   text not null,
  summary       text,
  has_image     boolean not null default false,
  image_url     text,
  image_summary text,
  image_preview_data_url text,
  images       jsonb not null default '[]'::jsonb,
  created_at    timestamptz not null default now(),
  primary key (id, tenant_id),
  constraint ck_wb_feedback_type check (type in ('bug', 'suggestion'))
);

alter table wecom_bot.wb_feedback add column if not exists image_url text;
alter table wecom_bot.wb_feedback add column if not exists image_preview_data_url text;
alter table wecom_bot.wb_feedback add column if not exists images jsonb not null default '[]'::jsonb;

create index if not exists ix_wb_feedback_group_created
  on wecom_bot.wb_feedback (tenant_id, group_id, created_at desc);
create index if not exists ix_wb_feedback_type_created
  on wecom_bot.wb_feedback (tenant_id, type, created_at desc);
