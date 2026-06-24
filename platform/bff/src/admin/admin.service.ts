import { Injectable, type OnModuleInit } from "@nestjs/common";
import { SEED_ROLE_SCOPES } from "@platform/authz";
import { sql } from "../db/pg.js";
import { ensureCoreSchema } from "../db/migrate.js";
import { loadManifests } from "../modules/registry.js";
import { EnforcerService } from "../authz/enforcer.service.js";
import { PLATFORM_PERMISSION_CATALOG } from "./permission-catalog.js";

const SCOPE_LABEL: Record<string, string> = {
  all: "全部数据",
  custom: "自定数据",
  dept: "本部门",
  dept_and_child: "本部门及以下",
  self: "仅本人",
};

/** 组织 / 系统管理：部门树、用户、角色、菜单。 */
@Injectable()
export class AdminService implements OnModuleInit {
  constructor(private readonly enforcer: EnforcerService) {}

  async onModuleInit() {
    await ensureCoreSchema();
    // 内置角色（与 authz 种子一致），便于 UI 展示与编辑
    for (const [key, scope] of Object.entries(SEED_ROLE_SCOPES)) {
      const name =
        { admin: "超级管理员", "tenant-admin": "租户管理员", "dept-manager": "部门经理", staff: "普通员工" }[key] ??
        key;
      await sql`
        insert into platform_core.role (key, name, data_scope, builtin)
        values (${key}, ${name}, ${scope}, true)
        on conflict (key) do update set data_scope = excluded.data_scope
      `;
    }
    // 非 admin 内置角色：首次给全部模块权限（=改造前行为；可在 UI 调整）。admin 走通配。
    const allKeys = (await loadManifests()).flatMap((m) =>
      (m.permissions ?? []).flatMap((p) => p.actions.map((a) => `${p.resource}:${a}`)),
    );
    if (allKeys.length) {
      const rows = await sql<{ id: string; key: string }[]>`
        select id, key from platform_core.role
        where builtin = true and key <> 'admin'
          and not exists (select 1 from platform_core.role_permission rp where rp.role_id = role.id)
      `;
      for (const r of rows) await this.setRolePermissions(r.id, allKeys);
    }

    // 模块 manifest 声明的角色授权（roleBindings）：幂等、只增不删地补授到 role_permission。
    // 取代各模块迁移直写底座表——每次启动都跑，可覆盖运维在 UI 后建的业务角色（迁移只跑一次做不到）。
    for (const m of await loadManifests()) {
      for (const rb of m.roleBindings ?? []) {
        for (const permKey of rb.grant) {
          await sql`
            insert into platform_core.role_permission (role_id, perm_key)
            select r.id, ${permKey}
            from platform_core.role r
            where r.key = ${rb.role}
              and not exists (
                select 1 from platform_core.role_permission rp
                where rp.role_id = r.id and rp.perm_key = ${permKey}
              )
          `;
        }
      }
    }
    this.enforcer.rebuild();
  }

  // ---------------- 部门 ----------------
  async departmentTree() {
    const rows = await sql<any[]>`
      select d.path, d.name, d.parent_path, d.status, d.remark, d.level, d.sort,
             to_char(d.created_at, 'YYYY-MM-DD HH24:MI:SS') as "createTime",
             (select count(*)::int from platform_core.app_user u where u.primary_dept = d.path) as "userCount"
      from platform_core.department d
      order by d.level, d.sort, d.path
    `;
    const byPath = new Map(
      rows.map((d) => [
        d.path,
        { ...d, id: d.path, pid: d.parent_path, children: [] as any[] },
      ]),
    );
    const roots: any[] = [];
    for (const d of rows) {
      const node = byPath.get(d.path);
      if (d.parent_path && byPath.has(d.parent_path)) byPath.get(d.parent_path).children.push(node);
      else roots.push(node);
    }
    return roots;
  }

  async createDepartment(d: { name: string; pid?: string; status?: string; remark?: string }) {
    const parent = d.pid || null;
    const path = parent ? `${parent}/${d.name}` : d.name;
    const level = parent ? parent.split("/").length : 0;
    await sql`
      insert into platform_core.department (path, name, parent_path, level, status, remark)
      values (${path}, ${d.name}, ${parent}, ${level}, ${d.status ?? "active"}, ${d.remark ?? null})
      on conflict (path) do nothing
    `;
    return { path };
  }

  async updateDepartment(path: string, d: { name?: string; status?: string; remark?: string }) {
    await sql`
      update platform_core.department set
        name = coalesce(${d.name ?? null}, name),
        status = coalesce(${d.status ?? null}, status),
        remark = ${d.remark ?? null}
      where path = ${path}
    `;
    return { path };
  }

  async deleteDepartment(path: string) {
    const [row] = await sql<{ kids: number }[]>`
      select count(*)::int kids from platform_core.department where parent_path = ${path}
    `;
    if ((row?.kids ?? 0) > 0) throw new Error("存在下级部门，不能删除");
    await sql`delete from platform_core.department where path = ${path}`;
    return { path };
  }

  // ---------------- 用户 ----------------
  async users(opts: { dept?: string; q?: string; page?: number; pageSize?: number }) {
    const pageSize = Math.min(opts.pageSize ?? 20, 200);
    const page = Math.max(opts.page ?? 1, 1);
    const offset = (page - 1) * pageSize;
    const deptCond = opts.dept
      ? sql`and (u.primary_dept = ${opts.dept} or u.primary_dept like ${opts.dept + "/%"})`
      : sql``;
    const q = opts.q?.trim();
    const qCond = q
      ? sql`and (u.name ilike ${"%" + q + "%"} or u.email ilike ${"%" + q + "%"} or u.account ilike ${"%" + q + "%"})`
      : sql``;
    const items = await sql`
      select id, account, email, name, gender, phone, alias, primary_dept, status, remark, logto_id,
             to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') as "createTime"
      from platform_core.app_user u
      where 1=1 ${deptCond} ${qCond}
      order by u.name limit ${pageSize} offset ${offset}
    `;
    const [totalRow] = await sql<{ total: number }[]>`
      select count(*)::int total from platform_core.app_user u where 1=1 ${deptCond} ${qCond}
    `;
    return { items, total: totalRow?.total ?? 0, page, pageSize };
  }

  async createUser(u: any) {
    // 本地认证:logto_id 现在只是用户登录标识。优先用 account 作标识,无 account 则回填行 id。
    const [row] = await sql<any[]>`
      insert into platform_core.app_user (account, email, name, gender, phone, primary_dept, depts, status, remark, logto_id)
      values (${u.account ?? null}, ${u.email ?? null}, ${u.name}, ${u.gender ?? null}, ${u.phone ?? null},
              ${u.primary_dept ?? null}, ${sql.json(u.primary_dept ? [u.primary_dept] : [])},
              ${u.status ?? "active"}, ${u.remark ?? null}, ${u.account ?? null})
      returning id
    `;
    const uid = u.account || row.id;
    if (!u.account) await sql`update platform_core.app_user set logto_id = ${uid} where id = ${row.id}`;
    await this.setUserRoles(uid, ["staff"]);
    return row;
  }

  async updateUser(id: string, u: any) {
    await sql`
      update platform_core.app_user set
        account = ${u.account ?? null}, email = ${u.email ?? null}, name = coalesce(${u.name ?? null}, name),
        gender = ${u.gender ?? null}, phone = ${u.phone ?? null}, primary_dept = ${u.primary_dept ?? null},
        status = coalesce(${u.status ?? null}, status), remark = ${u.remark ?? null}
      where id = ${id}
    `;
    return { id };
  }

  async deleteUser(id: string) {
    await sql`delete from platform_core.app_user where id = ${id}`;
    return { id };
  }

  // ---------------- 角色 ----------------
  async roles(opts: { q?: string } = {}) {
    const q = opts.q?.trim();
    const qCond = q ? sql`where name ilike ${"%" + q + "%"} or key ilike ${"%" + q + "%"}` : sql``;
    const rows = await sql<any[]>`
      select id, key, name, data_scope as "dataScope", status, remark, builtin,
             to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') as "createTime"
      from platform_core.role ${qCond} order by builtin desc, created_at
    `;
    return rows.map((r) => ({ ...r, dataScopeLabel: SCOPE_LABEL[r.dataScope] ?? r.dataScope }));
  }

  async createRole(r: any) {
    const [row] = await sql<any[]>`
      insert into platform_core.role (key, name, data_scope, status, remark)
      values (${r.key}, ${r.name}, ${r.dataScope ?? "self"}, ${r.status ?? "active"}, ${r.remark ?? null})
      returning id
    `;
    if (Array.isArray(r.permissions)) await this.setRolePermissions(row.id, r.permissions);
    await this.setRoleDepts(row.id, r.dataScope === "custom" ? (r.deptPaths ?? []) : []);
    this.enforcer.rebuild();
    return row;
  }

  async updateRole(id: string, r: any) {
    await sql`
      update platform_core.role set
        name = coalesce(${r.name ?? null}, name), data_scope = coalesce(${r.dataScope ?? null}, data_scope),
        status = coalesce(${r.status ?? null}, status), remark = ${r.remark ?? null}
      where id = ${id} and builtin = false
    `;
    if (Array.isArray(r.permissions)) await this.setRolePermissions(id, r.permissions);
    if (r.dataScope !== undefined) {
      await this.setRoleDepts(id, r.dataScope === "custom" ? (r.deptPaths ?? []) : []);
    }
    this.enforcer.rebuild();
    return { id };
  }

  async deleteRole(id: string) {
    await sql`delete from platform_core.role where id = ${id} and builtin = false`;
    this.enforcer.rebuild();
    return { id };
  }

  async rolePermissions(id: string): Promise<string[]> {
    const rows = await sql<{ perm_key: string }[]>`
      select perm_key from platform_core.role_permission where role_id = ${id}
    `;
    return rows.map((r) => r.perm_key);
  }

  /** 权限目录里所有合法的按钮级权限 key(平台原生 + 各模块 manifest)。 */
  private async validPermKeys(): Promise<Set<string>> {
    const out = new Set<string>();
    const walk = (nodes: any[]) => {
      for (const n of nodes ?? []) {
        if (n.perm) out.add(n.perm as string);
        if (n.children) walk(n.children);
      }
    };
    walk(await this.permissionTree());
    return out;
  }

  async setRolePermissions(id: string, keys: string[]) {
    // 底座防护:只接受权限目录里真实存在的 key,拒绝拼错/孤儿/跨模块乱塞,避免库与 manifest 跑偏。
    const valid = await this.validPermKeys();
    const bad = [...new Set(keys)].filter((k) => !valid.has(k));
    if (bad.length) throw new Error(`非法权限标识(不在权限目录中): ${bad.join(", ")}`);
    await sql`delete from platform_core.role_permission where role_id = ${id}`;
    if (keys.length) {
      await sql`
        insert into platform_core.role_permission ${sql(keys.map((k) => ({ role_id: id, perm_key: k })))}
      `;
    }
  }

  async roleDepts(id: string): Promise<string[]> {
    const rows = await sql<{ dept_path: string }[]>`
      select dept_path from platform_core.role_dept where role_id = ${id}
    `;
    return rows.map((r) => r.dept_path);
  }
  async setRoleDepts(id: string, paths: string[]) {
    await sql`delete from platform_core.role_dept where role_id = ${id}`;
    if (paths.length) {
      await sql`insert into platform_core.role_dept ${sql(paths.map((p) => ({ role_id: id, dept_path: p })))}`;
    }
  }

  /** 权限树：平台原生目录(代码声明) + 各业务模块 manifest 权限，合并为 目录→菜单→按钮 树。 */
  async permissionTree() {
    const manifests = await loadManifests();
    const moduleNodes = manifests.map((m) => ({
      key: m.id,
      title: m.name,
      type: "catalog" as const,
      children: (m.permissions ?? []).map((p) => ({
        key: p.resource,
        title: p.description ?? p.resource,
        type: "menu" as const,
        children: p.actions.map((a) => ({
          key: `${p.resource}:${a}`,
          title: `${a}`,
          type: "button" as const,
          perm: `${p.resource}:${a}`,
        })),
      })),
    }));
    return [...PLATFORM_PERMISSION_CATALOG, ...moduleNodes];
  }

  // ---------------- 用户 → 角色 分配 ----------------
  async userRoles(logtoId: string): Promise<string[]> {
    const rows = await sql<{ role_key: string }[]>`
      select role_key from platform_core.user_role where logto_id = ${logtoId}
    `;
    return rows.map((r) => r.role_key);
  }

  async setUserRoles(logtoId: string, roleKeys: string[]) {
    // 每个员工恒含 staff 基础角色(HR 落地页 /hr/home + 基础自助权限);功能角色叠加其上。
    // 漏配 staff 会导致登录默认页 404,故在此强制兜底,新建/编辑角色都生效。
    const keys = roleKeys.includes("staff") ? roleKeys : ["staff", ...roleKeys];
    await sql`delete from platform_core.user_role where logto_id = ${logtoId}`;
    await sql`insert into platform_core.user_role ${sql(keys.map((k) => ({ logto_id: logtoId, role_key: k })))}`;
    // 关键:改用户角色后必须重建判定引擎,否则常驻 enforcer 里旧的 用户→角色 grouping 不会被清,
    // 导致"降权/改角色不生效"(老角色权限残留到下次重启)。
    this.enforcer.rebuild();
    return { logtoId, roles: keys };
  }

  // ---------------- 岗位 ----------------
  async positions() {
    return sql`
      select p.id, p.code, p.name, p.sort, p.status, p.remark,
             (select count(*)::int from platform_core.user_position up where up.position_id = p.id) as "memberCount",
             to_char(p.created_at,'YYYY-MM-DD HH24:MI:SS') as "createTime"
      from platform_core.position p order by p.sort, p.created_at
    `;
  }
  async createPosition(d: { code: string; name: string; sort?: number; status?: string; remark?: string }) {
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.position (code, name, sort, status, remark)
      values (${d.code}, ${d.name}, ${d.sort ?? 0}, ${d.status ?? "active"}, ${d.remark ?? null})
      returning id
    `;
    return row;
  }
  async updatePosition(id: string, d: any) {
    await sql`
      update platform_core.position set
        name = coalesce(${d.name ?? null}, name), code = coalesce(${d.code ?? null}, code),
        sort = coalesce(${d.sort ?? null}, sort), status = coalesce(${d.status ?? null}, status),
        remark = ${d.remark ?? null}
      where id = ${id}
    `;
    return { id };
  }
  async deletePosition(id: string) {
    await sql`delete from platform_core.position where id = ${id}`;
    return { id };
  }

  // ---------------- 用户 → 岗位 分配 ----------------
  async userPositions(logtoId: string): Promise<string[]> {
    const rows = await sql<{ position_id: string }[]>`
      select position_id from platform_core.user_position where logto_id = ${logtoId}
    `;
    return rows.map((r) => r.position_id);
  }
  async setUserPositions(logtoId: string, positionIds: string[]) {
    await sql`delete from platform_core.user_position where logto_id = ${logtoId}`;
    if (positionIds.length > 0) {
      await sql`insert into platform_core.user_position ${sql(
        positionIds.map((pid) => ({ logto_id: logtoId, position_id: pid })),
      )}`;
    }
    return { logtoId, positions: positionIds };
  }
  /** 某岗位下的在岗人员（供按岗位筛人/查看岗位成员）。 */
  async positionMembers(id: string) {
    return sql`
      select u.id, u.name, u.account, u.primary_dept, u.logto_id
      from platform_core.user_position up
      join platform_core.app_user u on u.logto_id = up.logto_id
      where up.position_id = ${id} order by u.name
    `;
  }

  // ---------------- 通知公告 ----------------
  async announcements(opts: { activeOnly?: boolean } = {}) {
    const cond = opts.activeOnly ? sql`where status = 'published'` : sql``;
    return sql`
      select id, title, content, level, status, created_by as "createdBy",
             to_char(created_at,'YYYY-MM-DD HH24:MI:SS') as "createTime"
      from platform_core.announcement ${cond} order by created_at desc limit 100
    `;
  }
  async createAnnouncement(p: { sub: string }, d: any) {
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.announcement (title, content, level, status, created_by)
      values (${d.title}, ${d.content}, ${d.level ?? "info"}, ${d.status ?? "published"}, ${p.sub})
      returning id
    `;
    return row;
  }
  async updateAnnouncement(id: string, d: any) {
    await sql`update platform_core.announcement set title=coalesce(${d.title ?? null},title),
      content=coalesce(${d.content ?? null},content), level=coalesce(${d.level ?? null},level),
      status=coalesce(${d.status ?? null},status) where id=${id}`;
    return { id };
  }
  async deleteAnnouncement(id: string) {
    await sql`delete from platform_core.announcement where id=${id}`;
    return { id };
  }

  // ---------------- 数据字典 ----------------
  async dictTypes() {
    return sql`
      select id, code, name, status, remark,
             (select count(*)::int from platform_core.dict_item i where i.type_code = t.code) as "itemCount"
      from platform_core.dict_type t order by created_at
    `;
  }
  async createDictType(d: any) {
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.dict_type (code, name, status, remark)
      values (${d.code}, ${d.name}, ${d.status ?? "active"}, ${d.remark ?? null}) returning id
    `;
    return row;
  }
  async updateDictType(id: string, d: any) {
    await sql`update platform_core.dict_type set name=coalesce(${d.name ?? null},name),
      status=coalesce(${d.status ?? null},status), remark=${d.remark ?? null} where id=${id}`;
    return { id };
  }
  async deleteDictType(id: string) {
    const [t] = await sql<{ code: string }[]>`select code from platform_core.dict_type where id=${id}`;
    if (t) await sql`delete from platform_core.dict_item where type_code=${t.code}`;
    await sql`delete from platform_core.dict_type where id=${id}`;
    return { id };
  }
  async dictItems(typeCode: string) {
    return sql`
      select id, type_code as "typeCode", label, value, sort, status
      from platform_core.dict_item where type_code=${typeCode} order by sort, label
    `;
  }
  async createDictItem(d: any) {
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.dict_item (type_code, label, value, sort, status)
      values (${d.typeCode}, ${d.label}, ${d.value}, ${d.sort ?? 0}, ${d.status ?? "active"}) returning id
    `;
    return row;
  }
  async updateDictItem(id: string, d: any) {
    await sql`update platform_core.dict_item set label=coalesce(${d.label ?? null},label),
      value=coalesce(${d.value ?? null},value), sort=coalesce(${d.sort ?? null},sort),
      status=coalesce(${d.status ?? null},status) where id=${id}`;
    return { id };
  }
  async deleteDictItem(id: string) {
    await sql`delete from platform_core.dict_item where id=${id}`;
    return { id };
  }

  // ---------------- 菜单（只读：平台原生 + 模块 manifest 下发） ----------------
  async menuTree() {
    const manifests = await loadManifests();
    const platform = [
      { id: "workspace", title: "工作台", type: "menu", path: "/workspace", permission: "", children: [] },
      {
        id: "system",
        title: "系统管理",
        type: "catalog",
        path: "/system",
        permission: "",
        children: [
          { id: "sys-user", title: "用户管理", type: "menu", path: "/system/user", permission: "" },
          { id: "sys-role", title: "角色管理", type: "menu", path: "/system/role", permission: "" },
          { id: "sys-menu", title: "菜单管理", type: "menu", path: "/system/menu", permission: "" },
          { id: "sys-dept", title: "部门管理", type: "menu", path: "/system/department", permission: "" },
        ],
      },
    ];
    const modules = manifests.map((m) => ({
      id: m.id,
      title: m.name,
      type: "catalog" as const,
      path: m.frontend.basePath,
      permission: "",
      source: "manifest",
      children: m.frontend.menu.map((it) => ({
        id: `${m.id}:${it.key}`,
        title: it.title,
        type: "menu" as const,
        path: it.path,
        permission: (it.requires ?? []).join(", "),
      })),
    }));
    return [...platform, ...modules];
  }

  async stats() {
    const [u] = await sql<{ users: number }[]>`select count(*)::int users from platform_core.app_user`;
    const [d] = await sql<{ depts: number }[]>`select count(*)::int depts from platform_core.department`;
    const [r] = await sql<{ roles: number }[]>`select count(*)::int roles from platform_core.role`;
    return { users: u?.users ?? 0, depts: d?.depts ?? 0, roles: r?.roles ?? 0 };
  }
}
