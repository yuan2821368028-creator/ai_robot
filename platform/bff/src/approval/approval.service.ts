import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Principal } from "../auth/token.js";
import { jsonb, sql } from "../db/pg.js";
import { EventsService } from "../events/events.service.js";

type ApproverType = "user" | "role" | "dept_manager" | "initiator";
type NodeMode = "single" | "any" | "all";
interface NodeRow {
  seq: number;
  name: string;
  approver_type: ApproverType;
  approver_ref: string | null;
  mode: NodeMode;
  condition: any;
}
const TS = "YYYY-MM-DD HH24:MI:SS";

/**
 * 审批中心：多级可配审批流引擎。
 * 流程定义(approval_flow)+ 有序节点(approval_flow_node，按条件裁剪)→ 运行实例(approval_instance)
 * → 每节点为各审批人开任务(approval_task)；或签一人过即过、会签全过才过；逐节点推进直至终态。
 */
@Injectable()
export class ApprovalService {
  constructor(private readonly events: EventsService) {}

  // ───────────────────────── 流程定义 ─────────────────────────
  listFlows(p: Principal) {
    return sql`
      select f.id, f.key, f.name, f.description, f.enabled,
             (select count(*) from platform_approval.approval_flow_node n where n.flow_id = f.id)::int as "nodeCount",
             to_char(f.created_at, ${TS}) as "createTime"
      from platform_approval.approval_flow f
      where f.tenant_id = ${p.tenantId ?? "default"}
      order by f.created_at desc`;
  }

  async getFlow(id: string) {
    const [flow] = await sql`
      select id, key, name, description, form_schema as "formSchema", enabled
      from platform_approval.approval_flow where id = ${id}`;
    if (!flow) throw new NotFoundException("流程不存在");
    const nodes = await sql`
      select seq, name, approver_type as "approverType", approver_ref as "approverRef", mode, condition
      from platform_approval.approval_flow_node where flow_id = ${id} order by seq`;
    return { ...flow, nodes };
  }

  async saveFlow(
    p: Principal,
    body: { id?: string; key: string; name: string; description?: string; formSchema?: any; enabled?: boolean; nodes: any[] },
  ) {
    const tenant = p.tenantId ?? "default";
    let flowId = body.id;
    if (flowId) {
      await sql`
        update platform_approval.approval_flow
        set name = ${body.name}, description = ${body.description ?? null},
            form_schema = ${body.formSchema ? jsonb(body.formSchema) : null},
            enabled = ${body.enabled ?? true}, updated_at = now()
        where id = ${flowId} and tenant_id = ${tenant}`;
    } else {
      const [f] = await sql<{ id: string }[]>`
        insert into platform_approval.approval_flow (key, name, description, form_schema, enabled, tenant_id, created_by)
        values (${body.key}, ${body.name}, ${body.description ?? null},
                ${body.formSchema ? jsonb(body.formSchema) : null}, ${body.enabled ?? true}, ${tenant}, ${p.sub})
        returning id`;
      flowId = f!.id;
    }
    await sql`delete from platform_approval.approval_flow_node where flow_id = ${flowId}`;
    const nodes = body.nodes ?? [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      await sql`
        insert into platform_approval.approval_flow_node (flow_id, seq, name, approver_type, approver_ref, mode, condition)
        values (${flowId}, ${i}, ${n.name}, ${n.approverType}, ${n.approverRef ?? null},
                ${n.mode ?? "single"}, ${n.condition ? jsonb(n.condition) : null})`;
    }
    return this.getFlow(flowId!);
  }

  async deleteFlow(id: string) {
    await sql`delete from platform_approval.approval_flow where id = ${id}`;
    return { ok: true };
  }

  // ───────────────────────── 审批人解析 ─────────────────────────
  private async resolveApprovers(node: NodeRow, initiator: string): Promise<string[]> {
    switch (node.approver_type) {
      case "user":
        return node.approver_ref ? [node.approver_ref] : [];
      case "initiator":
        return [initiator];
      case "role": {
        if (!node.approver_ref) return [];
        const rows = await sql<{ logto_id: string }[]>`
          select logto_id from platform_core.user_role where role_key = ${node.approver_ref}`;
        return rows.map((r) => r.logto_id);
      }
      case "dept_manager": {
        const [u] = await sql<{ dept: string | null }[]>`
          select primary_dept as dept from platform_core.app_user where logto_id = ${initiator}`;
        const dept = u?.dept;
        if (!dept) return [];
        // 部门负责人 = 持 dept-manager 角色，且其部门为发起人部门或其祖先；取最具体一层（可多人=该层按节点 mode 会签/或签）。
        const rows = await sql<{ logto_id: string; primary_dept: string }[]>`
          select u.logto_id, u.primary_dept
          from platform_core.app_user u
          join platform_core.user_role ur on ur.logto_id = u.logto_id and ur.role_key = 'dept-manager'
          where ${dept} = u.primary_dept or ${dept} like u.primary_dept || '/%'
          order by length(u.primary_dept) desc`;
        if (!rows.length) return [];
        const top = rows[0]!.primary_dept;
        return rows.filter((r) => r.primary_dept === top).map((r) => r.logto_id);
      }
      default:
        return [];
    }
  }

  /** 节点条件：null 恒启用；否则 {field,op,value} 或其数组(AND) 对 payload 求值。 */
  private condOk(condition: any, payload: any): boolean {
    if (!condition) return true;
    const arr = Array.isArray(condition) ? condition : [condition];
    return arr.every((c: any) => {
      const v = payload?.[c.field];
      const t = c.value;
      switch (c.op) {
        case ">": return v > t;
        case ">=": return v >= t;
        case "<": return v < t;
        case "<=": return v <= t;
        case "==": return v == t;
        case "!=": return v != t;
        default: return true;
      }
    });
  }

  // ───────────────────────── 发起 / 推进 ─────────────────────────
  async start(
    p: Principal,
    body: { flowKey?: string; flow?: string; title: string; payload?: any; sourceType?: string; sourceRef?: string },
  ) {
    const tenant = p.tenantId ?? "default";
    const key = body.flowKey ?? body.flow;
    const [flow] = await sql<{ id: string; name: string }[]>`
      select id, name from platform_approval.approval_flow
      where key = ${key ?? ""} and tenant_id = ${tenant} and enabled = true`;
    if (!flow) throw new BadRequestException(`审批流程不存在或未启用：${key}`);
    const nodes = await sql<NodeRow[]>`
      select seq, name, approver_type, approver_ref, mode, condition
      from platform_approval.approval_flow_node where flow_id = ${flow.id} order by seq`;
    const applicable = nodes.filter((n) => this.condOk(n.condition, body.payload));
    const history = [{ at: new Date().toISOString(), by: p.sub, event: "start", node: "发起" }];
    const [inst] = await sql<{ id: string }[]>`
      insert into platform_approval.approval_instance
        (flow, flow_id, title, initiator, tenant_id, state, payload, source_type, source_ref, history)
      values (${flow.name}, ${flow.id}, ${body.title}, ${p.sub}, ${tenant}, 'pending',
              ${body.payload ? jsonb(body.payload) : null}, ${body.sourceType ?? null}, ${body.sourceRef ?? null},
              ${jsonb(history)})
      returning id`;
    // 业务单据绑定的审批：先广播「已提交」，业务模块据此把单据置为审批中（事件驱动，无跨上下文耦合）。
    if (body.sourceType) {
      await this.events.publish("platform.approval.started", {
        instanceId: inst!.id,
        flowKey: key,
        sourceType: body.sourceType,
        sourceRef: body.sourceRef ?? null,
        title: body.title,
        initiator: p.sub,
      });
    }
    await this.openFrom(inst!.id, applicable, p.sub, body.title);
    return this.get(inst!.id);
  }

  /** 审批到达终态（通过/驳回）时广播，携带 source 让业务模块回写单据状态。 */
  private async emitCompleted(instanceId: string, result: "approved" | "rejected") {
    const [i] = await sql<
      { flow: string; title: string; initiator: string; source_type: string | null; source_ref: string | null }[]
    >`select flow, title, initiator, source_type, source_ref
      from platform_approval.approval_instance where id = ${instanceId}`;
    if (!i?.source_type) return;
    await this.events.publish("platform.approval.completed", {
      instanceId,
      result,
      flow: i.flow,
      title: i.title,
      initiator: i.initiator,
      sourceType: i.source_type,
      sourceRef: i.source_ref,
    });
  }

  /** 从候选节点里找第一个能解析出审批人的开任务；都解析不出（无审批人）则整单通过。 */
  private async openFrom(instanceId: string, candidates: NodeRow[], initiator: string, title: string) {
    for (const node of candidates) {
      const approvers = [...new Set(await this.resolveApprovers(node, initiator))];
      if (!approvers.length) continue;
      await sql`update platform_approval.approval_instance set current_seq = ${node.seq}, updated_at = now() where id = ${instanceId}`;
      for (const a of approvers) {
        await sql`
          insert into platform_approval.approval_task (instance_id, node_seq, node_name, approver_id, mode)
          values (${instanceId}, ${node.seq}, ${node.name}, ${a}, ${node.mode})`;
        await this.notify(a, `待审批：${node.name} - ${title}`);
      }
      return;
    }
    await sql`update platform_approval.approval_instance set state = 'approved', updated_at = now() where id = ${instanceId}`;
    await this.notify(initiator, `审批通过：${title}`);
    await this.emitCompleted(instanceId, "approved");
  }

  private async notify(userId: string, title: string) {
    await sql`
      insert into hr.notification (user_id, kind, title, body, link_path, tenant_id)
      values (${userId}, 'approval', ${title}, null, '/platform/approval', 'default')`.catch(() => {});
  }

  // ───────────────────────── 审批（对一条任务操作）─────────────────────────
  async act(taskId: string, p: Principal, event: "APPROVE" | "REJECT", comment?: string) {
    const [task] = await sql<
      { instance_id: string; node_seq: number; node_name: string; approver_id: string; mode: NodeMode; status: string }[]
    >`select instance_id, node_seq, node_name, approver_id, mode, status
      from platform_approval.approval_task where id = ${taskId}`;
    if (!task) throw new NotFoundException("审批任务不存在");
    if (task.approver_id !== p.sub) throw new BadRequestException("这不是你的审批任务");
    if (task.status !== "pending") throw new BadRequestException("该任务已处理");
    const [inst] = await sql<
      { id: string; initiator: string; flow_id: string; state: string; payload: any; title: string; history: any[] }[]
    >`select id, initiator, flow_id, state, payload, title, history
      from platform_approval.approval_instance where id = ${task.instance_id}`;
    if (!inst || inst.state !== "pending") throw new BadRequestException("审批单已结束");

    await sql`
      update platform_approval.approval_task
      set status = ${event === "APPROVE" ? "approved" : "rejected"}, comment = ${comment ?? null}, acted_at = now()
      where id = ${taskId}`;
    const history = [
      ...(inst.history ?? []),
      { at: new Date().toISOString(), by: p.sub, event, node: task.node_name, comment: comment ?? null },
    ];

    if (event === "REJECT") {
      await sql`update platform_approval.approval_task set status = 'skipped' where instance_id = ${inst.id} and status = 'pending'`;
      await sql`update platform_approval.approval_instance set state = 'rejected', history = ${jsonb(history)}, updated_at = now() where id = ${inst.id}`;
      await this.notify(inst.initiator, `审批被驳回：${inst.title}`);
      await this.emitCompleted(inst.id, "rejected");
      return this.get(inst.id);
    }

    // 通过：判该节点是否完成（会签需全过；或签/单人本人过即过、其余置 skipped）
    const [pendingRow] = await sql<{ c: number }[]>`
      select count(*)::int as c from platform_approval.approval_task
      where instance_id = ${inst.id} and node_seq = ${task.node_seq} and status = 'pending'`;
    const stillPending = pendingRow!.c;
    if (task.mode !== "all" && stillPending > 0) {
      await sql`update platform_approval.approval_task set status = 'skipped'
        where instance_id = ${inst.id} and node_seq = ${task.node_seq} and status = 'pending'`;
    }
    const nodeDone = task.mode === "all" ? stillPending === 0 : true;
    await sql`update platform_approval.approval_instance set history = ${jsonb(history)}, updated_at = now() where id = ${inst.id}`;
    if (nodeDone) {
      const next = await sql<NodeRow[]>`
        select seq, name, approver_type, approver_ref, mode, condition
        from platform_approval.approval_flow_node
        where flow_id = ${inst.flow_id} and seq > ${task.node_seq} order by seq`;
      const applicable = next.filter((n) => this.condOk(n.condition, inst.payload));
      await this.openFrom(inst.id, applicable, inst.initiator, inst.title);
    }
    return this.get(inst.id);
  }

  // ───────────────────────── 查询 ─────────────────────────
  async get(id: string) {
    const [inst] = await sql`
      select i.id, i.flow, i.flow_id as "flowId", i.title, i.initiator, iu.name as "initiatorName",
             i.state, i.current_seq as "currentSeq", i.payload, i.source_type as "sourceType", i.source_ref as "sourceRef",
             i.history, to_char(i.created_at, ${TS}) as "createTime", to_char(i.updated_at, ${TS}) as "updateTime"
      from platform_approval.approval_instance i
      left join platform_core.app_user iu on iu.logto_id = i.initiator
      where i.id = ${id}`;
    if (!inst) throw new NotFoundException("审批单不存在");
    const tasks = await sql`
      select t.id, t.node_seq as "nodeSeq", t.node_name as "nodeName", t.approver_id as "approverId",
             au.name as "approverName", t.mode, t.status, t.comment,
             to_char(t.acted_at, ${TS}) as "actedTime", to_char(t.created_at, ${TS}) as "createTime"
      from platform_approval.approval_task t
      left join platform_core.app_user au on au.logto_id = t.approver_id
      where t.instance_id = ${id} order by t.node_seq, t.created_at`;
    return { ...inst, tasks };
  }

  /** 我发起的（initiated）/ 全部，按状态过滤。 */
  list(p: Principal, opts: { state?: string; initiated?: boolean }) {
    const initiatedCond = opts.initiated ? sql`and i.initiator = ${p.sub}` : sql``;
    const stateCond = opts.state ? sql`and i.state = ${opts.state}` : sql``;
    return sql`
      select i.id, i.flow, i.title, i.initiator, iu.name as "initiatorName", i.state,
             to_char(i.created_at, ${TS}) as "createTime"
      from platform_approval.approval_instance i
      left join platform_core.app_user iu on iu.logto_id = i.initiator
      where i.tenant_id = ${p.tenantId ?? "default"} ${initiatedCond} ${stateCond}
      order by i.created_at desc limit 200`;
  }

  /** 我的待办审批（任务级）。 */
  myTasks(p: Principal) {
    return sql`
      select t.id, t.node_name as "nodeName", t.mode,
             i.id as "instanceId", i.title, i.flow, i.initiator, iu.name as "initiatorName",
             to_char(t.created_at, ${TS}) as "createTime"
      from platform_approval.approval_task t
      join platform_approval.approval_instance i on i.id = t.instance_id
      left join platform_core.app_user iu on iu.logto_id = i.initiator
      where t.approver_id = ${p.sub} and t.status = 'pending' and i.state = 'pending'
      order by t.created_at desc limit 200`;
  }
}
