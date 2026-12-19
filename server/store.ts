import fs from 'fs';
import path from 'path';
import {
  SEED_APPROVERS,
  SEED_BUDGETS,
  SEED_POLICIES,
  SEED_REQUESTS,
  SEED_VENDORS,
} from '../src/shared/seedData';
import { SEED_AUDIT_LOGS, SEED_NOTIFICATIONS } from '../src/shared/seedAudit';
import { computeProcessMetrics, sortQueueByPriority } from '../src/shared/workflowEngine';
import type {
  AppStatePayload,
  ApproverProfile,
  AuditLogEntry,
  BudgetAccount,
  NotificationRecord,
  PolicyRule,
  VendorRecord,
  WorkflowRequest,
} from '../src/shared/types';

interface PersistedStore {
  requests: WorkflowRequest[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationRecord[];
  policies: PolicyRule[];
  approvers: ApproverProfile[];
  budgets: BudgetAccount[];
  vendors: VendorRecord[];
  appliedFixIds: string[];
  autoRedactContact: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'flowledger-store.json');

function createSeedStore(): PersistedStore {
  return {
    requests: structuredClone(SEED_REQUESTS),
    auditLogs: structuredClone(SEED_AUDIT_LOGS),
    notifications: structuredClone(SEED_NOTIFICATIONS),
    policies: structuredClone(SEED_POLICIES),
    approvers: structuredClone(SEED_APPROVERS),
    budgets: structuredClone(SEED_BUDGETS),
    vendors: structuredClone(SEED_VENDORS),
    appliedFixIds: [],
    autoRedactContact: true,
  };
}

let memoryStore: PersistedStore | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): PersistedStore {
  if (memoryStore) return memoryStore;
  try {
    if (STORE_PATH.startsWith(DATA_DIR + path.sep) && fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedStore>;
      if (parsed && Array.isArray(parsed.requests) && Array.isArray(parsed.approvers)) {
        memoryStore = {
          requests: parsed.requests,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          policies: Array.isArray(parsed.policies) ? parsed.policies : structuredClone(SEED_POLICIES),
          approvers: parsed.approvers,
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : structuredClone(SEED_BUDGETS),
          vendors: Array.isArray(parsed.vendors) ? parsed.vendors : structuredClone(SEED_VENDORS),
          appliedFixIds: Array.isArray(parsed.appliedFixIds) ? parsed.appliedFixIds : [],
          autoRedactContact:
            typeof parsed.autoRedactContact === 'boolean' ? parsed.autoRedactContact : true,
        };
        return memoryStore;
      }
    }
  } catch {
    // Fall back to fresh seeded state if file is unreadable
  }
  memoryStore = createSeedStore();
  saveStore(memoryStore);
  return memoryStore;
}

export function saveStore(store: PersistedStore): void {
  memoryStore = store;
  try {
    ensureDataDir();
    if (STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
    }
  } catch {
    // Continue with in-memory store if disk write is restricted
  }
}

export function resetStore(): PersistedStore {
  const fresh = createSeedStore();
  saveStore(fresh);
  return fresh;
}

export function buildStatePayload(store: PersistedStore): AppStatePayload {
  const sortedRequests = sortQueueByPriority(store.requests);
  const sortedAuditLogs = [...store.auditLogs].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const sortedNotifications = [...store.notifications].sort(
    (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime()
  );
  const appliedFixIds = Array.isArray(store.appliedFixIds) ? store.appliedFixIds : [];
  return {
    requests: sortedRequests,
    auditLogs: sortedAuditLogs,
    notifications: sortedNotifications,
    policies: store.policies,
    approvers: store.approvers,
    budgets: store.budgets,
    vendors: store.vendors,
    metrics: computeProcessMetrics(sortedRequests, appliedFixIds),
    appliedFixIds,
    autoRedactContact: store.autoRedactContact,
  };
}
