-- 平台库初始化：启用 pgvector，建 Logto 专用库
CREATE EXTENSION IF NOT EXISTS vector;

-- Logto 独立库（与平台业务库分离）
SELECT 'CREATE DATABASE logto'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'logto')\gexec

-- 平台核心 schema（与各业务模块 schema 物理隔离的约定示例）
CREATE SCHEMA IF NOT EXISTS platform_core;   -- 配置/审计/文件元数据等
CREATE SCHEMA IF NOT EXISTS platform_authz;  -- casbin 策略持久化
CREATE SCHEMA IF NOT EXISTS platform_approval;
-- 业务模块各自的 schema 由模块迁移自行创建，例如 supply_chain / crm_pms ...
