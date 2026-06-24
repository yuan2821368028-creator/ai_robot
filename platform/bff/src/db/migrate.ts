import { sql } from "./pg.js";

/**
 * 平台共享底座的核心表（idempotent，启动时跑）。schema 已由 infra init SQL 建好。
 * 各业务模块的表由模块自己的迁移负责，不在此处。
 */
export async function ensureCoreSchema(): Promise<void> {
  await sql.unsafe(`
    -- 配置中心
    create table if not exists platform_core.config_entry (
      key         text primary key,
      value       jsonb not null,
      description text,
      updated_at  timestamptz not null default now()
    );
    insert into platform_core.config_entry (key, value, description)
    values (
      'ui.ai.float.enabled',
      'false'::jsonb,
      '控制右下角全局 AI 悬浮助手是否显示'
    )
    on conflict (key) do nothing;

    -- feature flag（缺省视为开启，模块默认可见；显式 false 即对线上隐身）
    create table if not exists platform_core.feature_flag (
      key         text primary key,
      enabled     boolean not null default true,
      description text,
      updated_at  timestamptz not null default now()
    );

    -- 审计日志
    create table if not exists platform_core.audit_log (
      id          bigint generated always as identity primary key,
      ts          timestamptz not null default now(),
      actor       text not null,
      actor_kind  text not null default 'user',   -- user | service-account
      tenant_id   text not null default 'default',
      action      text not null,                  -- 形如 demo:item:create
      resource    text,
      method      text,
      path        text,
      status      int,
      meta        jsonb
    );
    create index if not exists audit_log_ts_idx on platform_core.audit_log (ts desc);

    -- 文件元数据（对象存于 SeaweedFS，元数据在此）
    create table if not exists platform_core.file_object (
      id          uuid primary key default gen_random_uuid(),
      bucket      text not null,
      object_key  text not null,
      filename    text not null,
      content_type text,
      size        bigint,
      owner       text not null,
      tenant_id   text not null default 'default',
      created_at  timestamptz not null default now(),
      uploaded    boolean not null default false
    );
    -- 文档密级（业务模块按文件控查看/下载；null=不受限，向后兼容）。project|pm_pmo|leader_pmo
    alter table platform_core.file_object add column if not exists confidentiality text;

    -- 事件总线 outbox（写库与发事件同事务，relay 再投递 NATS）
    create table if not exists platform_core.outbox (
      id          bigint generated always as identity primary key,
      subject     text not null,
      payload     jsonb not null,
      created_at  timestamptz not null default now(),
      published_at timestamptz
    );
    create index if not exists outbox_unpublished_idx on platform_core.outbox (id) where published_at is null;

    -- 事件消费幂等：consumer = "<模块>:<handler>"，event_id = outbox.id。
    -- 平台事件宿主分发前查重，避免 NATS at-least-once 重投导致重复处理。
    create table if not exists platform_core.processed_event (
      consumer     text not null,
      event_id     bigint not null,
      processed_at timestamptz not null default now(),
      primary key (consumer, event_id)
    );

    -- 事件消费死信：handler 抛错时落库留痕（payload 完整，可人工重放），并累加重试次数。
    -- 配合「先抢占 processed_event、失败则回滚抢占」，保证失败事件不被静默吞掉。
    create table if not exists platform_core.dead_event (
      consumer        text not null,
      event_id        bigint not null,
      subject         text not null,
      payload         jsonb,
      error           text,
      retry_count     int not null default 1,
      first_failed_at timestamptz not null default now(),
      failed_at       timestamptz not null default now(),
      primary key (consumer, event_id)
    );

    -- 通知发送记录
    create table if not exists platform_core.notification (
      id          uuid primary key default gen_random_uuid(),
      channel     text not null default 'wecom',
      recipient   text not null,
      title       text,
      body        text not null,
      status      text not null default 'pending', -- pending | sent | failed
      created_at  timestamptz not null default now(),
      sent_at     timestamptz,
      error       text
    );

    -- 审批实例（XState 状态机持久化）
    create table if not exists platform_approval.approval_instance (
      id          uuid primary key default gen_random_uuid(),
      flow        text not null,
      title       text not null,
      initiator   text not null,
      approver    text,
      tenant_id   text not null default 'default',
      state       text not null default 'pending',  -- pending | approved | rejected
      payload     jsonb,
      history     jsonb not null default '[]',
      created_at  timestamptz not null default now(),
      updated_at  timestamptz not null default now()
    );
    create index if not exists approval_state_idx on platform_approval.approval_instance (state, approver);

    -- 多级可配审批流：流程定义 + 节点 + 任务（扩展上面的单步审批为多节点引擎）
    alter table platform_approval.approval_instance add column if not exists flow_id uuid;
    alter table platform_approval.approval_instance add column if not exists current_seq int;
    alter table platform_approval.approval_instance add column if not exists source_type text;
    alter table platform_approval.approval_instance add column if not exists source_ref text;

    create table if not exists platform_approval.approval_flow (
      id          uuid primary key default gen_random_uuid(),
      key         text not null,
      name        text not null,
      description text,
      form_schema jsonb,
      enabled     boolean not null default true,
      tenant_id   text not null default 'default',
      created_by  text,
      created_at  timestamptz not null default now(),
      updated_at  timestamptz not null default now(),
      unique (tenant_id, key)
    );
    create table if not exists platform_approval.approval_flow_node (
      id            uuid primary key default gen_random_uuid(),
      flow_id       uuid not null references platform_approval.approval_flow(id) on delete cascade,
      seq           int  not null,
      name          text not null,
      approver_type text not null,                  -- user | role | dept_manager | initiator
      approver_ref  text,                           -- user logto_id / role_key / null
      mode          text not null default 'single', -- single | any(或签) | all(会签)
      condition     jsonb                           -- {field,op,value} 或其数组(AND);null=恒启用
    );
    create index if not exists approval_node_flow_idx on platform_approval.approval_flow_node (flow_id, seq);

    create table if not exists platform_approval.approval_task (
      id          uuid primary key default gen_random_uuid(),
      instance_id uuid not null references platform_approval.approval_instance(id) on delete cascade,
      node_seq    int  not null,
      node_name   text,
      approver_id text not null,
      mode        text not null default 'single',
      status      text not null default 'pending', -- pending | approved | rejected | skipped
      comment     text,
      acted_at    timestamptz,
      created_at  timestamptz not null default now()
    );
    create index if not exists approval_task_approver_idx on platform_approval.approval_task (approver_id, status);
    create index if not exists approval_task_instance_idx on platform_approval.approval_task (instance_id, node_seq);

    -- 组织：部门树（path 为全路径，如 天下先智创机器人/产研部/机电组）
    create table if not exists platform_core.department (
      path        text primary key,
      name        text not null,
      parent_path text,
      level       int  not null default 0,
      sort        int  not null default 0
    );
    create index if not exists department_parent_idx on platform_core.department (parent_path);

    -- 组织：用户目录（身份规范来源是 Logto；此为平台镜像，供组织/RBAC 本地查询）
    create table if not exists platform_core.app_user (
      id           uuid primary key default gen_random_uuid(),
      logto_id     text,
      account      text,
      email        text unique,
      name         text not null,
      gender       text,
      phone        text,
      alias        text,
      primary_dept text,
      depts        jsonb not null default '[]',
      status       text not null default 'active',
      created_at   timestamptz not null default now()
    );
    create index if not exists app_user_dept_idx on platform_core.app_user (primary_dept);

    -- 部门补充列（演示风格：状态/备注/创建时间）
    alter table platform_core.department add column if not exists status     text not null default 'active';
    alter table platform_core.department add column if not exists remark     text;
    alter table platform_core.department add column if not exists created_at  timestamptz not null default now();
    alter table platform_core.app_user   add column if not exists remark     text;

    -- 角色（绑定数据范围，喂 Casbin ABAC）
    create table if not exists platform_core.role (
      id          uuid primary key default gen_random_uuid(),
      key         text unique not null,
      name        text not null,
      data_scope  text not null default 'self',   -- all/tenant/department/self
      status      text not null default 'active',
      remark      text,
      builtin     boolean not null default false,
      created_at  timestamptz not null default now()
    );
    -- 角色 → 权限 key（resource:action），来源为模块 manifest 权限目录
    create table if not exists platform_core.role_permission (
      role_id   uuid not null references platform_core.role(id) on delete cascade,
      perm_key  text not null,
      primary key (role_id, perm_key)
    );
    -- 角色 → 部门（data_scope=custom 自定数据权限时，可见部门集合）
    create table if not exists platform_core.role_dept (
      role_id   uuid not null references platform_core.role(id) on delete cascade,
      dept_path text not null,
      primary key (role_id, dept_path)
    );

    -- 用户 → 角色（按 Logto sub=logto_id 匹配；真实 token 不带 roles 时由此解析）
    create table if not exists platform_core.user_role (
      logto_id  text not null,
      role_key  text not null,
      primary key (logto_id, role_key)
    );

    -- 岗位
    create table if not exists platform_core.position (
      id         uuid primary key default gen_random_uuid(),
      code       text unique not null,
      name       text not null,
      sort       int  not null default 0,
      status     text not null default 'active',
      remark     text,
      created_at timestamptz not null default now()
    );

    -- 用户 → 岗位（多对多，按 logto_id；岗位=干什么活，模块据此判工作权限，如 material 按岗位推专业）
    create table if not exists platform_core.user_position (
      logto_id    text not null,
      position_id uuid not null,
      primary key (logto_id, position_id)
    );

    -- 种子：研发专业岗位（code 稳定，material 按 code 映射专业；on conflict 幂等）
    insert into platform_core.position (code, name, sort) values
      ('eng-mechanical', '机械工程师', 1),
      ('eng-electrical', '电气工程师', 2),
      ('eng-software',   '软件工程师', 3),
      ('eng-algorithm',  '算法工程师', 4),
      ('eng-testing',    '测试工程师', 5),
      ('eng-planning',   '方案规划工程师', 6)
    on conflict (code) do nothing;

    -- 数据字典：类型 + 条目
    create table if not exists platform_core.dict_type (
      id         uuid primary key default gen_random_uuid(),
      code       text unique not null,
      name       text not null,
      status     text not null default 'active',
      remark     text,
      created_at timestamptz not null default now()
    );
    create table if not exists platform_core.dict_item (
      id         uuid primary key default gen_random_uuid(),
      type_code  text not null,
      label      text not null,
      value      text not null,
      sort       int  not null default 0,
      status     text not null default 'active',
      created_at timestamptz not null default now()
    );
    create index if not exists dict_item_type_idx on platform_core.dict_item (type_code, sort);

    -- 通知公告
    create table if not exists platform_core.announcement (
      id          uuid primary key default gen_random_uuid(),
      title       text not null,
      content     text not null,
      level       text not null default 'info',   -- info | warning | important
      status      text not null default 'published',
      created_by  text,
      created_at  timestamptz not null default now()
    );

    -- AI Copilot 会话记录（按用户隔离，跨设备保留）
    create table if not exists platform_core.ai_conversation (
      id          uuid primary key default gen_random_uuid(),
      user_id     text not null,                  -- logto sub（owner）
      tenant_id   text not null default 'default',
      title       text not null,
      created_at  timestamptz not null default now(),
      updated_at  timestamptz not null default now()
    );
    create index if not exists ai_conversation_user_idx
      on platform_core.ai_conversation (user_id, updated_at desc);

    create table if not exists platform_core.ai_message (
      id              uuid primary key default gen_random_uuid(),
      conversation_id uuid not null references platform_core.ai_conversation(id) on delete cascade,
      role            text not null,              -- user | assistant
      content         text not null,              -- 渲染文本（markdown）
      parts           jsonb,                      -- 可选：工具调用/确认卡片，用于忠实回放
      created_at      timestamptz not null default now()
    );
    create index if not exists ai_message_conv_idx
      on platform_core.ai_message (conversation_id, created_at);
  `);
}
