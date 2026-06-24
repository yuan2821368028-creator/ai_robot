/**
 * 模块内任务调度器(进程内 cron)。把 wb_task 加载成定时作业并按 cron 触发。
 * 注意:平台已有 module-cron 宿主驱动 manifest.schedules(runDailySummaries)。本调度器用于更细粒度、
 * 数据库里动态增删的每群任务(daily_summary/mcp_query/broadcast),独立于平台 schedules。
 *
 * 自带一个标准 5 段 cron 匹配器(分 时 日 月 周;支持 *、列表 a,b、范围 a-b、步进），每分钟对齐 tick。
 * 不引入外部依赖,避免改 lockfile。reload 热更新、按 type 分派、每 job 独立 try/catch 互不影响、坏 cron 跳过+日志。
 */
import type { Group, Task } from "../types.js";
import { generateDaily } from "../summary/daily.js";
import { runAgent } from "../agent/loop.js";
import type { McpManager } from "../agent/mcp.js";

/**
 * 调度器运行所需的协作依赖(由 startRuntime 注入)。
 * Scheduler 自身只管 cron 触发;到点后用这些依赖去解密生成日报 / 跑 Agent / 发 Webhook。
 */
export interface SchedulerDeps {
  /** 数据目录(= WECOM_DATA_DIR)。 */
  dataDir: string;
  /** 当前解密 key(hex)。每次触发现读,支持热轮换。 */
  currentKey(): string;
  /** 按 id 取群配置(含 webhook/persona);未注册返回 undefined。 */
  getGroup(groupId: string): Group | undefined;
  /** 取全部启用的群(broadcast groups=[all] 用)。 */
  listGroups(): Group[];
  /** 主动推到群:优先智能机器人 aibot_send_msg(按 chatid),无 chatid 回落 webhook。 */
  push(group: Group, text: string): Promise<void>;
  /** 已连接的 MCP 管理器(mcp_query 走 Agent 时用)。 */
  mcp: McpManager;
  /** 今天日期 YYYY-MM-DD(CST);可注入便于测试,默认取系统当天。 */
  today?(): string;
}

/** 解析后的一段 cron 字段:命中的整数集合。 */
type CronField = Set<number>;

interface CronSpec {
  minute: CronField;
  hour: CronField;
  dom: CronField; // 1-31
  month: CronField; // 1-12
  dow: CronField; // 0-6 (0=Sunday)
}

interface Job {
  task: Task;
  cron: CronSpec;
}

/** 解析单个字段(如 通配、步进、范围 a-b、列表 0,15,30)到命中整数集合。越界/非法抛错。 */
function parseField(raw: string, min: number, max: number): CronField {
  const out = new Set<number>();
  for (const part of raw.split(",")) {
    const token = part.trim();
    if (!token) throw new Error(`empty cron field part in "${raw}"`);

    let step = 1;
    let range = token;
    const slash = token.indexOf("/");
    if (slash !== -1) {
      range = token.slice(0, slash);
      step = Number(token.slice(slash + 1));
      if (!Number.isInteger(step) || step <= 0) throw new Error(`bad cron step in "${token}"`);
    }

    let lo: number;
    let hi: number;
    if (range === "*") {
      lo = min;
      hi = max;
    } else {
      const dash = range.indexOf("-");
      if (dash !== -1) {
        lo = Number(range.slice(0, dash));
        hi = Number(range.slice(dash + 1));
      } else {
        lo = Number(range);
        hi = lo;
      }
      if (!Number.isInteger(lo) || !Number.isInteger(hi)) throw new Error(`bad cron range in "${token}"`);
      if (lo < min || hi > max || lo > hi) throw new Error(`cron range out of bounds in "${token}"`);
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  if (out.size === 0) throw new Error(`cron field "${raw}" matches nothing`);
  return out;
}

/** 解析标准 5 段 cron("分 时 日 月 周")。非法抛错(供 reload 跳过坏任务)。 */
function parseCron(expr: string): CronSpec {
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5) throw new Error(`cron must have 5 fields, got ${fields.length}: "${expr}"`);
  return {
    minute: parseField(fields[0]!, 0, 59),
    hour: parseField(fields[1]!, 0, 23),
    dom: parseField(fields[2]!, 1, 31),
    month: parseField(fields[3]!, 1, 12),
    dow: parseField(fields[4]!, 0, 6),
  };
}

/**
 * 某时刻是否命中 cron。dom/dow 采用标准 cron 语义:
 * 若 dom 与 dow 都非通配(都不是全集),则任一命中即触发(OR);否则两者都须命中(AND)。
 */
function cronMatches(spec: CronSpec, d: Date): boolean {
  const minute = d.getMinutes();
  const hour = d.getHours();
  const dom = d.getDate();
  const month = d.getMonth() + 1;
  const dow = d.getDay();

  if (!spec.minute.has(minute) || !spec.hour.has(hour) || !spec.month.has(month)) return false;

  const domRestricted = spec.dom.size !== 31;
  const dowRestricted = spec.dow.size !== 7;
  if (domRestricted && dowRestricted) {
    return spec.dom.has(dom) || spec.dow.has(dow);
  }
  return spec.dom.has(dom) && spec.dow.has(dow);
}

function todayCst(): string {
  const d = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export class Scheduler {
  private readonly deps: SchedulerDeps;
  private jobs: Job[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** 防同一分钟重复触发(对齐误差时)。 */
  private lastTickMinute = "";

  constructor(deps: SchedulerDeps) {
    this.deps = deps;
  }

  /**
   * 用最新任务列表重建作业表(热更新:停掉旧的,装上新的)。
   * 只装 enabled 且 cron 合法的任务;坏 cron 跳过并日志,不影响其余任务。
   * @param tasks 启用的任务列表
   */
  reload(tasks: Task[]): void {
    const next: Job[] = [];
    for (const task of tasks) {
      if (!task.enabled) continue;
      if (!task.cron) {
        console.warn(`[scheduler] task ${task.id} (${task.type}) has no cron, skipped`);
        continue;
      }
      try {
        next.push({ task, cron: parseCron(task.cron) });
      } catch (err) {
        console.error(`[scheduler] bad cron for task ${task.id}: ${task.cron} — ${(err as Error).message}`);
      }
    }
    this.jobs = next;
  }

  /** 启动定时 tick(每分钟对齐检查一次)。 */
  start(): void {
    if (this.timer) return;
    const scheduleNext = (): void => {
      const now = Date.now();
      // 对齐到下一个整分边界。
      const delay = 60_000 - (now % 60_000);
      this.timer = setTimeout(() => {
        this.tick(new Date());
        scheduleNext();
      }, delay);
    };
    scheduleNext();
  }

  /** 停止定时 tick。 */
  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** 一次分钟 tick:跑出所有命中的 job,各自独立 try/catch。 */
  private tick(now: Date): void {
    const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
    if (minuteKey === this.lastTickMinute) return;
    this.lastTickMinute = minuteKey;

    for (const job of this.jobs) {
      if (!cronMatches(job.cron, now)) continue;
      void this.runJob(job.task).catch((err) => {
        console.error(`[scheduler] job ${job.task.id} (${job.task.type}) failed:`, err);
      });
    }
  }

  /** 按 type 分派执行一个到点任务。每种类型自带边界处理,异常向上抛由 tick 兜底。 */
  private async runJob(task: Task): Promise<void> {
    switch (task.type) {
      case "daily_summary":
        await this.runDailySummary(task);
        break;
      case "mcp_query":
        await this.runMcpQuery(task);
        break;
      case "broadcast":
        await this.runBroadcast(task);
        break;
      default:
        console.warn(`[scheduler] unknown task type for ${task.id}: ${task.type}`);
    }
  }

  private async runDailySummary(task: Task): Promise<void> {
    if (!task.groupId) {
      console.warn(`[scheduler] daily_summary task ${task.id} has no groupId, skipped`);
      return;
    }
    const group = this.deps.getGroup(task.groupId);
    if (!group) {
      console.warn(`[scheduler] daily_summary task ${task.id}: group ${task.groupId} missing`);
      return;
    }
    const day = (this.deps.today ?? todayCst)();
    const report = await generateDaily(this.deps.dataDir, this.deps.currentKey(), group, day);
    if (report) await this.deps.push(group, report);
  }

  private async runMcpQuery(task: Task): Promise<void> {
    if (!task.groupId) {
      console.warn(`[scheduler] mcp_query task ${task.id} has no groupId, skipped`);
      return;
    }
    const group = this.deps.getGroup(task.groupId);
    if (!group) {
      console.warn(`[scheduler] mcp_query task ${task.id}: group ${task.groupId} missing`);
      return;
    }
    const query = typeof task.payload.query === "string" ? task.payload.query : "";
    if (!query) {
      console.warn(`[scheduler] mcp_query task ${task.id} has empty payload.query, skipped`);
      return;
    }
    const reply = await runAgent(group, query, this.deps.mcp);
    const text = reply.trim();
    if (text) await this.deps.push(group, text);
  }

  private async runBroadcast(task: Task): Promise<void> {
    const text = typeof task.payload.text === "string" ? task.payload.text.trim() : "";
    if (!text) {
      console.warn(`[scheduler] broadcast task ${task.id} has empty payload.text, skipped`);
      return;
    }
    const targets = this.resolveBroadcastGroups(task);
    for (const group of targets) {
      try {
        await this.deps.push(group, text);
      } catch (err) {
        // 单群发送失败不影响其它群。
        console.error(`[scheduler] broadcast task ${task.id} to group ${group.id} failed:`, err);
      }
    }
  }

  /** broadcast 目标群解析:payload.groups = ["all"] 或 id 列表。 */
  private resolveBroadcastGroups(task: Task): Group[] {
    const raw = task.payload.groups;
    const ids = Array.isArray(raw) ? raw.filter((g): g is string => typeof g === "string") : [];
    if (ids.length === 0 || ids.includes("all")) return this.deps.listGroups();
    const out: Group[] = [];
    for (const id of ids) {
      const g = this.deps.getGroup(id);
      if (g) out.push(g);
    }
    return out;
  }
}
