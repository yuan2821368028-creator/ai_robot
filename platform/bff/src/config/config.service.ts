import { Injectable, type OnModuleInit } from "@nestjs/common";
import { jsonb, sql } from "../db/pg.js";
import { ensureCoreSchema } from "../db/migrate.js";

export interface FeatureFlag {
  key: string;
  enabled: boolean;
  description?: string;
}

/** 配置中心 + feature flag。flag 缺省视为开启（模块默认可见），显式 false 即隐身。 */
@Injectable()
export class ConfigService implements OnModuleInit {
  async onModuleInit() {
    await ensureCoreSchema();
  }

  async listFlags(): Promise<FeatureFlag[]> {
    return sql<FeatureFlag[]>`
      select key, enabled, description from platform_core.feature_flag order by key
    `;
  }

  /** 单个 flag 是否开启；未登记的 flag 默认开启。 */
  async isEnabled(key: string): Promise<boolean> {
    const [row] = await sql<{ enabled: boolean }[]>`
      select enabled from platform_core.feature_flag where key = ${key}
    `;
    return row?.enabled ?? true;
  }

  /** 批量查询，未登记默认开启。 */
  async enabledMap(keys: string[]): Promise<Record<string, boolean>> {
    const rows = keys.length
      ? await sql<{ key: string; enabled: boolean }[]>`
          select key, enabled from platform_core.feature_flag where key in ${sql(keys)}
        `
      : [];
    const explicit = new Map(rows.map((r) => [r.key, r.enabled]));
    return Object.fromEntries(keys.map((k) => [k, explicit.get(k) ?? true]));
  }

  async setFlag(key: string, enabled: boolean, description?: string): Promise<FeatureFlag> {
    const [row] = await sql<FeatureFlag[]>`
      insert into platform_core.feature_flag (key, enabled, description)
      values (${key}, ${enabled}, ${description ?? null})
      on conflict (key) do update set enabled = excluded.enabled,
        description = coalesce(excluded.description, platform_core.feature_flag.description),
        updated_at = now()
      returning key, enabled, description
    `;
    return row!;
  }

  async listConfig(): Promise<{ key: string; value: unknown }[]> {
    return sql<{ key: string; value: unknown }[]>`
      select key, value from platform_core.config_entry order by key
    `;
  }

  async getConfig<T = unknown>(key: string): Promise<T | null> {
    const [row] = await sql<{ value: T }[]>`
      select value from platform_core.config_entry where key = ${key}
    `;
    return row?.value ?? null;
  }

  async setConfig(key: string, value: unknown, description?: string): Promise<void> {
    await sql`
      insert into platform_core.config_entry (key, value, description)
      values (${key}, ${jsonb(value)}, ${description ?? null})
      on conflict (key) do update set value = excluded.value,
        description = coalesce(excluded.description, platform_core.config_entry.description),
        updated_at = now()
    `;
  }
}
