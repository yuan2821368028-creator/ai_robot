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
  image_summary text,
  created_at    timestamptz not null default now(),
  primary key (id, tenant_id),
  constraint ck_wb_feedback_type check (type in ('bug', 'suggestion'))
);

create index if not exists ix_wb_feedback_group_created
  on wecom_bot.wb_feedback (tenant_id, group_id, created_at desc);
create index if not exists ix_wb_feedback_type_created
  on wecom_bot.wb_feedback (tenant_id, type, created_at desc);
