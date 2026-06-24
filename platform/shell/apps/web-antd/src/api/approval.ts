import { requestClient } from '#/api/request';

export type ApproverType = 'user' | 'role' | 'dept_manager' | 'initiator';
export type NodeMode = 'single' | 'any' | 'all';

export interface ApprovalCondition {
  field: string;
  op: '>' | '>=' | '<' | '<=' | '==' | '!=';
  value: number | string;
}

export interface ApprovalFlowNode {
  seq?: number;
  name: string;
  approverType: ApproverType;
  approverRef?: null | string;
  mode: NodeMode;
  condition?: ApprovalCondition | ApprovalCondition[] | null;
}

export interface ApprovalFlow {
  id?: string;
  key: string;
  name: string;
  description?: string;
  enabled?: boolean;
  nodeCount?: number;
  nodes?: ApprovalFlowNode[];
}

export const listFlows = () => requestClient.get<ApprovalFlow[]>('/approvals/flows');
export const getFlow = (id: string) =>
  requestClient.get<ApprovalFlow>(`/approvals/flows/${id}`);
export const saveFlow = (body: ApprovalFlow) =>
  requestClient.post<ApprovalFlow>('/approvals/flows', body);
export const deleteFlow = (id: string) =>
  requestClient.delete(`/approvals/flows/${id}`);

export const startApproval = (body: {
  flowKey: string;
  title: string;
  payload?: Record<string, any>;
  sourceType?: string;
  sourceRef?: string;
}) => requestClient.post('/approvals', body);

export const listInstances = (params: { initiated?: boolean; state?: string }) =>
  requestClient.get<any[]>('/approvals', {
    params: { initiated: params.initiated ? 1 : undefined, state: params.state },
  });

export const myApprovalTasks = () =>
  requestClient.get<any[]>('/approvals/tasks/mine');

export const getInstance = (id: string) =>
  requestClient.get<any>(`/approvals/${id}`);

export const actTask = (taskId: string, kind: 'approve' | 'reject', comment?: string) =>
  requestClient.post(`/approvals/tasks/${taskId}/${kind}`, { comment });
