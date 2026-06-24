import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { CurrentPrincipal } from "../auth/principal.decorator.js";
import type { Principal } from "../auth/token.js";
import { AdminService } from "./admin.service.js";
import { MonitorService } from "./monitor.service.js";

function requireAdmin(p: Principal) {
  if (!p.roles.includes("admin")) throw new ForbiddenException("需要 admin 角色");
}

/** 平台组织/系统管理。读对登录用户开放；写需 admin。 */
@Controller("admin")
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly monitor: MonitorService,
  ) {}

  // 通知公告
  @Get("announcements")
  announcements(@Query("activeOnly") activeOnly?: string) {
    return this.admin.announcements({ activeOnly: activeOnly === "1" });
  }
  @Post("announcements")
  createAnnouncement(@CurrentPrincipal() p: Principal, @Body() b: any) {
    requireAdmin(p);
    return this.admin.createAnnouncement(p, b);
  }
  @Put("announcements/:id")
  updateAnnouncement(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Body() b: any) {
    requireAdmin(p);
    return this.admin.updateAnnouncement(id, b);
  }
  @Delete("announcements/:id")
  deleteAnnouncement(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    requireAdmin(p);
    return this.admin.deleteAnnouncement(id);
  }

  // 登录日志 / 客户端（Logto 已移除，保留空端点兼容前端）
  @Get("login-logs")
  loginLogs() {
    return [];
  }
  @Get("clients")
  clients() {
    return [];
  }

  // 缓存监控 / 在线用户
  @Get("cache")
  cacheInfo() {
    return this.monitor.cacheInfo();
  }
  @Get("online")
  onlineList(@Query("account") account?: string, @Query("ip") ip?: string) {
    return this.monitor.onlineList({ account, ip });
  }
  @Delete("online/:sub")
  forceLogout(@CurrentPrincipal() p: Principal, @Param("sub") sub: string) {
    requireAdmin(p);
    return this.monitor.forceLogout(sub);
  }

  @Get("stats")
  stats() {
    return this.admin.stats();
  }

  // 部门
  @Get("departments")
  departments() {
    return this.admin.departmentTree();
  }
  @Post("departments")
  createDept(@CurrentPrincipal() p: Principal, @Body() body: any) {
    requireAdmin(p);
    return this.admin.createDepartment(body);
  }
  @Put("departments")
  updateDept(
    @CurrentPrincipal() p: Principal,
    @Body() body: { path: string; name?: string; status?: string; remark?: string },
  ) {
    requireAdmin(p);
    return this.admin.updateDepartment(body.path, body);
  }
  @Delete("departments")
  deleteDept(@CurrentPrincipal() p: Principal, @Query("path") path: string) {
    requireAdmin(p);
    return this.admin.deleteDepartment(path);
  }

  // 用户
  @Get("users")
  users(
    @Query("dept") dept?: string,
    @Query("q") q?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.admin.users({
      dept,
      q,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }
  @Post("users")
  createUser(@CurrentPrincipal() p: Principal, @Body() body: any) {
    requireAdmin(p);
    return this.admin.createUser(body);
  }
  @Put("users/:id")
  updateUser(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Body() body: any) {
    requireAdmin(p);
    return this.admin.updateUser(id, body);
  }
  @Delete("users/:id")
  deleteUser(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    requireAdmin(p);
    return this.admin.deleteUser(id);
  }

  // 角色
  @Get("roles")
  roles(@Query("q") q?: string) {
    return this.admin.roles({ q });
  }
  @Get("roles/:id/permissions")
  rolePerms(@Param("id") id: string) {
    return this.admin.rolePermissions(id);
  }
  @Get("roles/:id/depts")
  roleDepts(@Param("id") id: string) {
    return this.admin.roleDepts(id);
  }
  @Post("roles")
  createRole(@CurrentPrincipal() p: Principal, @Body() body: any) {
    requireAdmin(p);
    return this.admin.createRole(body);
  }
  @Put("roles/:id")
  updateRole(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Body() body: any) {
    requireAdmin(p);
    return this.admin.updateRole(id, body);
  }
  @Delete("roles/:id")
  deleteRole(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    requireAdmin(p);
    return this.admin.deleteRole(id);
  }

  // 用户 → 角色 分配（:logtoId 为 Logto 用户 id）
  @Get("users/:logtoId/roles")
  userRoles(@Param("logtoId") logtoId: string) {
    return this.admin.userRoles(logtoId);
  }
  @Put("users/:logtoId/roles")
  setUserRoles(@CurrentPrincipal() p: Principal, @Param("logtoId") logtoId: string, @Body() body: { roles: string[] }) {
    requireAdmin(p);
    return this.admin.setUserRoles(logtoId, body.roles ?? []);
  }

  // 用户 → 岗位 分配
  @Get("users/:logtoId/positions")
  userPositions(@Param("logtoId") logtoId: string) {
    return this.admin.userPositions(logtoId);
  }
  @Put("users/:logtoId/positions")
  setUserPositions(@CurrentPrincipal() p: Principal, @Param("logtoId") logtoId: string, @Body() body: { positions: string[] }) {
    requireAdmin(p);
    return this.admin.setUserPositions(logtoId, body.positions ?? []);
  }

  // 岗位
  @Get("positions")
  positions() {
    return this.admin.positions();
  }
  @Post("positions")
  createPosition(@CurrentPrincipal() p: Principal, @Body() body: any) {
    requireAdmin(p);
    return this.admin.createPosition(body);
  }
  @Put("positions/:id")
  updatePosition(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Body() body: any) {
    requireAdmin(p);
    return this.admin.updatePosition(id, body);
  }
  @Delete("positions/:id")
  deletePosition(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    requireAdmin(p);
    return this.admin.deletePosition(id);
  }
  @Get("positions/:id/members")
  positionMembers(@Param("id") id: string) {
    return this.admin.positionMembers(id);
  }

  // 数据字典
  @Get("dict/types")
  dictTypes() {
    return this.admin.dictTypes();
  }
  @Post("dict/types")
  createDictType(@CurrentPrincipal() p: Principal, @Body() b: any) {
    requireAdmin(p);
    return this.admin.createDictType(b);
  }
  @Put("dict/types/:id")
  updateDictType(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Body() b: any) {
    requireAdmin(p);
    return this.admin.updateDictType(id, b);
  }
  @Delete("dict/types/:id")
  deleteDictType(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    requireAdmin(p);
    return this.admin.deleteDictType(id);
  }
  @Get("dict/items")
  dictItems(@Query("type") type: string) {
    return this.admin.dictItems(type);
  }
  @Post("dict/items")
  createDictItem(@CurrentPrincipal() p: Principal, @Body() b: any) {
    requireAdmin(p);
    return this.admin.createDictItem(b);
  }
  @Put("dict/items/:id")
  updateDictItem(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Body() b: any) {
    requireAdmin(p);
    return this.admin.updateDictItem(id, b);
  }
  @Delete("dict/items/:id")
  deleteDictItem(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    requireAdmin(p);
    return this.admin.deleteDictItem(id);
  }

  // 权限树（目录→菜单→按钮）/ 菜单
  @Get("permission-tree")
  permissionTree() {
    return this.admin.permissionTree();
  }
  @Get("menus")
  menus() {
    return this.admin.menuTree();
  }
}
