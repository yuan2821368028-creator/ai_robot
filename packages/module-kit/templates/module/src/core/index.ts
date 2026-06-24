/**
 * 能力核心（唯一真源）。API / MCP / CLI 三面都调用这里，逻辑只写一遍。
 * 鉴权与审计在三面的适配层统一处理（解析调用方 → Casbin 校验 capability.requires → 调 core → 审计）。
 */

export interface AuthContext {
  /** 调用主体：人 / Agent(service account) / 脚本，统一一个身份模型 */
  subjectId: string;
  subjectType: "user" | "agent" | "service";
  roles: string[];
  tenantId?: string;
  departmentId?: string;
}

export interface Item {
  id: string;
  name: string;
  createdAt: string;
}

export const core = {
  /** [read] 查询列表 */
  async listItems(_ctx: AuthContext, _input: { keyword?: string }): Promise<Item[]> {
    // TODO: 接独立 schema "__DB_SCHEMA__" 的数据访问层
    return [];
  },

  /** [write] 创建记录，并发布事件 __MODULE_ID__.item.created */
  async createItem(_ctx: AuthContext, input: { name: string }): Promise<Item> {
    // TODO: 写入 DB（schema __DB_SCHEMA__）→ 经平台 sdk-events 发布领域事件
    return { id: crypto.randomUUID(), name: input.name, createdAt: new Date().toISOString() };
  },
};

export type Core = typeof core;
