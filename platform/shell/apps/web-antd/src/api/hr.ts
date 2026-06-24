/**
 * HR(绩效与人力)业务接口。经 BFF 模块宿主挂载于 /api/hr/*。
 * requestClient 自动解包 {code,data,message} 信封并返回 data。
 */
import { requestClient } from '#/api/request';

// ===== 目标 =====
export interface Goal {
  id: string;
  title: string;
  ownerDept: null | string;
  projectId: null | string;
  period: null | string;
  targetMetric: null | string;
  targetValue: null | number;
  progressPct: number;
  status: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export const listGoals = (params?: { period?: string; status?: string }) =>
  requestClient.get<Goal[]>('/hr/goals', { params });
export const createGoal = (body: {
  title: string;
  period?: string;
  targetMetric?: string;
  targetValue?: number;
}) => requestClient.post<Goal>('/hr/goals', body);
export const updateGoal = (id: string, body: Partial<Goal>) =>
  requestClient.put<Goal>(`/hr/goals/${id}`, body);

// ===== 任务 =====
export interface Task {
  id: string;
  title: string;
  descriptionMd: null | string;
  type: string;
  priority: string;
  status: string;
  ownerId: null | string;
  ownerName: null | string;
  projectId: null | string;
  goalId: null | string;
  sourceType: string;
  estimatedHours: null | number;
  actualHours: number;
  weight: number;
  dueDate: null | string;
  createdAt: string;
  createdBy?: string;
  updatedAt: string;
}
export const listTasks = (params?: {
  status?: string;
  owner?: string;
  projectId?: string;
  goalId?: string;
  keyword?: string;
}) => requestClient.get<Task[]>('/hr/tasks', { params });
export const listTasksPage = (params: {
  status?: string;
  owner?: string;
  createdBy?: string;
  sourceType?: string;
  projectId?: string;
  goalId?: string;
  keyword?: string;
  page: number;
  pageSize: number;
}) => requestClient.get<{ items: Task[]; total: number }>('/hr/tasks', { params });
export const getTask = (id: string) => requestClient.get(`/hr/tasks/${id}`);

export type SummaryScope = 'self' | 'dept' | 'tenant';
export interface TaskSummary {
  scope: SummaryScope;
  total: number;
  active: number;
  done: number;
  overdue: number;
  dueSoon: number;
  byStatus: { status: string; n: number }[];
  byOwner: { userId: string; name: string; active: number; overdue: number }[];
}
export const getTaskSummary = () =>
  requestClient.get<TaskSummary>('/hr/tasks/summary');
export const createTask = (body: {
  title: string;
  descriptionMd?: string;
  priority?: string;
  ownerId?: string;
  projectId?: string;
  goalId?: string;
  estimatedHours?: number;
  weight?: number;
  dueDate?: string;
}) => requestClient.post<Task>('/hr/tasks', body);
export const updateTask = (id: string, body: Partial<Task>) =>
  requestClient.put<Task>(`/hr/tasks/${id}`, body);
export const assignTask = (
  id: string,
  body: { userId: string; allocationPct?: number; allocatedHours?: number; startWeek?: string; endWeek?: string },
) => requestClient.post(`/hr/tasks/${id}/assign`, body);

// ===== 周报 =====
export interface WeeklyReport {
  id: string;
  userId: string;
  userName: null | string;
  weekStart: string;
  summaryMd: null | string;
  documentId: null | string;
  hoursTotal: number;
  taskCount: number;
  status: string;
  closureKind: null | string;
  submittedAt: null | string;
}
export const listReports = (params?: { userId?: string; weekStart?: string; status?: string; recipientId?: string }) =>
  requestClient.get<WeeklyReport[]>('/hr/reports', { params });
export const listReportsPage = (params: {
  userId?: string;
  weekStart?: string;
  status?: string;
  recipientId?: string;
  page: number;
  pageSize: number;
}) =>
  requestClient.get<{ items: WeeklyReport[]; total: number }>('/hr/reports', {
    params,
  });
export const getReport = (id: string) => requestClient.get(`/hr/reports/${id}`);
export const reviewReport = (id: string, body: { rating?: number; commentMd?: string }) =>
  requestClient.post(`/hr/reports/${id}/review`, body);

// ===== 奖惩 =====
export interface RewardPenalty {
  id: string;
  userId: string;
  userName: null | string;
  type: string;
  category: null | string;
  title: string;
  severity: string;
  weightOverride: null | number;
  performanceImpact: boolean;
  source: string;
  occurredAt: null | string;
  recordedBy: string;
  createdAt: string;
}
export const listRewards = (params?: { userId?: string; type?: string }) =>
  requestClient.get<RewardPenalty[]>('/hr/rewards', { params });
export const listRewardsPage = (params: {
  userId?: string;
  type?: string;
  category?: string;
  severity?: string;
  source?: string;
  keyword?: string;
  page: number;
  pageSize: number;
}) =>
  requestClient.get<{ items: RewardPenalty[]; total: number }>('/hr/rewards', {
    params,
  });
export const createReward = (body: {
  userId: string;
  type: string;
  title: string;
  category?: string;
  detailMd?: string;
  severity?: string;
  performanceImpact?: boolean;
  occurredAt?: string;
}) => requestClient.post<RewardPenalty>('/hr/rewards', body);

// ===== 绩效 =====
export interface PerformanceMetric {
  id: string;
  userId: string;
  userName: null | string;
  period: string;
  saturationPct: null | number;
  baseEfficiencyScore: null | number;
  contributionScore: null | number;
  disciplinaryAdjustment: number;
  efficiencyScore: null | number;
  computedAt: string;
}
export const getPerformance = (params?: { userId?: string; period?: string }) =>
  requestClient.get<PerformanceMetric[]>('/hr/performance', { params });
export const explainPerformance = (params: { userId?: string; period: string }) =>
  requestClient.get('/hr/performance/explain', { params });
export const computePerformance = (body: { userId?: string; period: string }) =>
  requestClient.post('/hr/performance/compute', body);

// ===== 文档 =====
export interface DocumentItem {
  id: string;
  title: string;
  type: string;
  ownerId: string;
  ownerName: null | string;
  visibilityScope: string;
  status: string;
  updatedAt: string;
}
export const listDocuments = (params?: { type?: string; folderId?: string; keyword?: string }) =>
  requestClient.get<DocumentItem[]>('/hr/documents', { params });
export const listDocumentsPage = (params: {
  type?: string;
  folderId?: string;
  keyword?: string;
  ownerId?: string;
  status?: string;
  visibilityScope?: string;
  page: number;
  pageSize: number;
}) =>
  requestClient.get<{ items: DocumentItem[]; total: number }>('/hr/documents', {
    params,
  });
export const getDocument = (id: string) => requestClient.get(`/hr/documents/${id}`);
export const createDocument = (body: {
  title: string;
  type?: string;
  contentMd?: string;
  visibilityScope?: string;
}) => requestClient.post('/hr/documents', body);
export const updateDocument = (id: string, body: Record<string, any>) =>
  requestClient.put(`/hr/documents/${id}`, body);

// ===== 白板会议 =====
export interface Meeting {
  id: string;
  title: string;
  type: string;
  hostId: string;
  hostName: null | string;
  scheduledAt: string;
  status: string;
}
export const listMeetings = (params?: { status?: string; type?: string }) =>
  requestClient.get<Meeting[]>('/hr/meetings', { params });
export const getMeeting = (id: string) => requestClient.get(`/hr/meetings/${id}`);
export const createMeeting = (body: { title: string; type?: string; scheduledAt?: string }) =>
  requestClient.post('/hr/meetings', body);

// ===== 工单 =====
export interface TicketMember {
  id: string;
  name: null | string;
}
export interface Ticket {
  id: string;
  code: string;
  title: string;
  descriptionMd: null | string;
  projectId: null | string;
  projectName: null | string;
  projectNo: null | string;
  projectCustomer: null | string;
  projectRegion: null | string;
  category: string;
  equipmentModel: null | string;
  warrantyStatus: string;
  severity: string;
  priority: string;
  status: string;
  reporterId: string;
  reporterName: null | string;
  assigneeId: null | string;
  assigneeName: null | string;
  reportedAt: null | string;
  etaDoneDate: null | string;
  remark: null | string;
  customerName: null | string;
  customerContact: null | string;
  followers?: TicketMember[];
  discussion?: TicketMember[];
  createdAt: string;
}
export interface TicketOptions {
  equipmentModels: { label: string; value: string }[];
  categories: { label: string; value: string }[];
}
export const listTicketOptions = () =>
  requestClient.get<TicketOptions>('/hr/ticket-options');
export const listTickets = (params?: {
  status?: string;
  assigneeId?: string;
  severity?: string;
  keyword?: string;
}) => requestClient.get<Ticket[]>('/hr/tickets', { params });
export const listTicketsPage = (params: {
  status?: string;
  assigneeId?: string;
  severity?: string;
  priority?: string;
  keyword?: string;
  page: number;
  pageSize: number;
}) =>
  requestClient.get<{ items: Ticket[]; total: number }>('/hr/tickets', {
    params,
  });
export const getTicket = (id: string) => requestClient.get(`/hr/tickets/${id}`);

export interface TicketSummary {
  scope: SummaryScope;
  total: number;
  active: number;
  done: number;
  slaBreached: number;
  urgent: number;
  byStatus: { status: string; n: number }[];
  byAssignee: { userId: string; name: string; active: number; breached: number }[];
}
export const getTicketSummary = () =>
  requestClient.get<TicketSummary>('/hr/tickets/summary');
export const createTicket = (body: {
  title: string;
  descriptionMd?: string;
  projectId?: string;
  category?: string;
  equipmentModel?: string;
  warrantyStatus?: string;
  priority?: string;
  status?: string;
  reporterId?: string;
  reportedAt?: string;
  etaDoneDate?: string;
  remark?: string;
  followers?: string[];
  discussion?: string[];
}) => requestClient.post<Ticket>('/hr/tickets', body);
export const updateTicket = (id: string, body: Partial<Ticket>) =>
  requestClient.put<Ticket>(`/hr/tickets/${id}`, body);
export const assignTicket = (id: string, body: { toUserId: string; note?: string }) =>
  requestClient.post(`/hr/tickets/${id}/assign`, body);

// ===== 周期任务(可手动触发) =====
export const generateWeeklyDrafts = (body?: { weekStart?: string }) =>
  requestClient.post('/hr/jobs/weekly-generate', body ?? {});
export const finalizeWeeklyReports = (body?: { weekStart?: string }) =>
  requestClient.post('/hr/jobs/weekly-finalize', body ?? {});

// ===== 任务详情交互 =====
export const addTaskComment = (id: string, contentMd: string) =>
  requestClient.post(`/hr/tasks/${id}/comments`, { contentMd });

// ===== 会议白板交互 =====
export const startMeeting = (id: string) => requestClient.post(`/hr/meetings/${id}/start`, {});
export const endMeeting = (id: string) => requestClient.post(`/hr/meetings/${id}/end`, {});
export const addParticipant = (id: string, body: { userId: string; role?: string }) =>
  requestClient.post(`/hr/meetings/${id}/participants`, body);
export const addAgendaItem = (id: string, body: { documentId?: string; titleOverride?: string; orderIndex?: number }) =>
  requestClient.post(`/hr/meetings/${id}/items`, body);
export const recordMinute = (
  id: string,
  body: { type: string; contentMd: string; affectsUserId?: string; defaultSeverity?: string; dueDate?: string },
) => requestClient.post(`/hr/meetings/${id}/minutes`, body);
export const minuteToTask = (minuteId: string, body: { title?: string; ownerId?: string; dueDate?: string }) =>
  requestClient.post(`/hr/minutes/${minuteId}/to-task`, body);
export const minuteToReward = (minuteId: string, body: { severity?: string }) =>
  requestClient.post(`/hr/minutes/${minuteId}/to-reward`, body);
export const generateMeetingSummary = (id: string) => requestClient.post(`/hr/meetings/${id}/summary`, {});

// ===== 工单交互 =====
export const addTicketComment = (id: string, contentMd: string) =>
  requestClient.post(`/hr/tickets/${id}/comments`, { contentMd });
export const ticketToTask = (id: string, body: { ownerId?: string; dueDate?: string }) =>
  requestClient.post(`/hr/tickets/${id}/to-task`, body);

// ===== 文档交互 =====
export const listRevisions = (id: string) => requestClient.get(`/hr/documents/${id}/revisions`);
export const restoreRevision = (id: string, revisionNo: number) =>
  requestClient.post(`/hr/documents/${id}/restore`, { revisionNo });
export const listDocComments = (id: string) => requestClient.get(`/hr/documents/${id}/comments`);
export const addDocComment = (id: string, body: { contentMd: string }) =>
  requestClient.post(`/hr/documents/${id}/comments`, body);
export const listAccess = (id: string) => requestClient.get(`/hr/documents/${id}/access`);
export const grantAccess = (id: string, body: { userId: string; level: string }) =>
  requestClient.post(`/hr/documents/${id}/access`, body);
export const listMentions = (id: string) => requestClient.get(`/hr/documents/${id}/mentions`);
export const convertMention = (mentionId: string, body: { title?: string; ownerId?: string }) =>
  requestClient.post(`/hr/mentions/${mentionId}/convert`, body);

// ===== 文档草稿/邮件/附件 =====
export const saveDraft = (id: string, body: { contentMd: string; baseRevisionNo?: number; clientSeq?: number }) =>
  requestClient.put(`/hr/documents/${id}/draft`, body);
export const getDraft = (id: string) => requestClient.get(`/hr/documents/${id}/draft`);
export const sendDocumentEmail = (id: string, body: { to: string[]; cc?: string[]; subject?: string }) =>
  requestClient.post(`/hr/documents/${id}/email`, body);
export const listEmailSends = (id: string) => requestClient.get(`/hr/documents/${id}/email`);
export const listAttachments = (resourceType: string, resourceId: string) =>
  requestClient.get('/hr/attachments', { params: { resourceType, resourceId } });
export const addAttachment = (body: {
  resourceType: string;
  resourceId: string;
  fileObjectId: string;
  kind?: string;
  originalFilename?: string;
  contentType?: string;
  sizeBytes?: number;
}) => requestClient.post('/hr/attachments', body);
export const removeAttachment = (id: string) =>
  requestClient.delete(`/hr/attachments/${id}`);

// ===== 站内通知 =====
export const listNotifications = (unreadOnly = false) =>
  requestClient.get('/hr/notifications', { params: unreadOnly ? { unreadOnly: '1' } : {} });
export const markNotificationRead = (id?: string) => requestClient.post('/hr/notifications/read', id ? { id } : {});

// ===== 绩效重算 =====
export const recomputeWeekly = (weekStart?: string) =>
  requestClient.post('/hr/jobs/recompute-weekly', weekStart ? { weekStart } : {});

// ===== @提及选人 + 通知(收件箱) =====
export const searchUsers = (q?: string, limit = 10) =>
  requestClient.get<{ id: string; name: string; jobTitle?: string; dept?: string }[]>('/hr/users/search', { params: { q, limit } });
export const listMyNotifications = (unreadOnly = false) =>
  requestClient.get('/hr/notifications', { params: unreadOnly ? { unreadOnly: '1' } : {} });
export const markNotifRead = (id?: string) => requestClient.post('/hr/notifications/read', id ? { id } : {});

export const submitReport = (body: { weekStart: string; summaryMd?: string; entries?: any[]; recipients?: { recipientId: string; role?: string }[] }) =>
  requestClient.post('/hr/reports', body);

export const listDirectory = (q?: string) =>
  requestClient.get<{ id: string; name: string; email?: string; dept?: string; jobTitle?: string; hireDate?: string }[]>('/hr/directory', { params: { q } });
