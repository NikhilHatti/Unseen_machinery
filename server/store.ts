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
import { connectDb, getCollections, type UserDocument } from './db';

export interface PersistedStore {
  users: UserDocument[];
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

const SEED_EMPLOYEES_AND_ADMINS: UserDocument[] = [
  {
    id: 'role-admin-mehta',
    roleKey: 'admin',
    name: 'Arjun Mehta',
    email: 'arjun.mehta@meridian.in',
    roleTitle: 'Director · Meridian Components',
    department: 'Management',
  },
  {
    id: 'role-admin-audit',
    roleKey: 'admin',
    name: 'Admin / Auditor',
    email: 'audit@meridian.in',
    roleTitle: 'Governance Auditor',
    department: 'Management',
  },
  {
    id: 'role-admin',
    roleKey: 'admin',
    name: 'Admin / Auditor',
    email: 'audit@example.com',
    roleTitle: 'Governance Auditor',
    department: 'Management',
  },
  {
    id: 'role-rohan',
    roleKey: 'employee',
    name: 'Rohan Desai',
    email: 'rohan.desai@meridian.in',
    roleTitle: 'Engineering Tester',
    department: 'Engineering',
  },
  {
    id: 'role-neha',
    roleKey: 'employee',
    name: 'Neha Kulkarni',
    email: 'neha.kulkarni@meridian.in',
    roleTitle: 'Engineering Developer',
    department: 'Engineering',
  },
  {
    id: 'role-imran',
    roleKey: 'employee',
    name: 'Imran Shaikh',
    email: 'imran.shaikh@meridian.in',
    roleTitle: 'Operations Coordinator',
    department: 'Operations',
  },
  {
    id: 'role-kiran',
    roleKey: 'employee',
    name: 'Kiran Patil',
    email: 'kiran.patil@meridian.in',
    roleTitle: 'Admin Coordinator',
    department: 'Admin',
  },
  {
    id: 'role-nayeem',
    roleKey: 'employee',
    name: 'Nayeem Khan',
    email: 'nayeem.hr@example.com',
    roleTitle: 'HR Requestor',
    department: 'HR & People',
  },
];

function buildSeedUsers(): UserDocument[] {
  const approverUsers: UserDocument[] = SEED_APPROVERS.map((apr) => ({
    id: apr.id,
    roleKey: 'approver',
    name: apr.name,
    email: apr.email,
    roleTitle: apr.roleTitle,
    department: apr.department,
    backupApproverId: apr.backupApproverId,
    available: apr.available,
    unavailableReason: apr.unavailableReason,
    maxApprovalLimitInr: apr.maxApprovalLimitInr,
  }));
  return [...SEED_EMPLOYEES_AND_ADMINS, ...approverUsers];
}

function toApproverProfiles(users: UserDocument[]): ApproverProfile[] {
  return users
    .filter((u) => u.roleKey === 'approver')
    .map((u) => ({
      id: u.id,
      name: u.name,
      roleTitle: u.roleTitle,
      department: u.department,
      email: u.email,
      phone: u.phone,
      backupApproverId: u.backupApproverId ?? null,
      available: u.available ?? true,
      unavailableReason: u.unavailableReason,
      maxApprovalLimitInr: u.maxApprovalLimitInr ?? 100000,
    }));
}

function stripMongoId<T extends object>(doc: T & { _id?: unknown }): T {
  const { _id: _ignored, ...rest } = doc;
  return rest as T;
}

async function seedEmptyCollections(): Promise<void> {
  const cols = getCollections();

  const [userCount, reqCount, polCount, auditCount, noticeCount, budgetCount, vendorCount] =
    await Promise.all([
      cols.users.countDocuments(),
      cols.requests.countDocuments(),
      cols.policies.countDocuments(),
      cols.auditLogs.countDocuments(),
      cols.notifications.countDocuments(),
      cols.budgets.countDocuments(),
      cols.vendors.countDocuments(),
    ]);

  // Seed only when the database is empty so existing records persist across restarts.
  // Keep minimal realistic seed data (2 active requests) so each role stays uncluttered.
  if (
    userCount === 0 &&
    reqCount === 0 &&
    polCount === 0 &&
    auditCount === 0 &&
    noticeCount === 0 &&
    budgetCount === 0 &&
    vendorCount === 0
  ) {
    const seedUsers = buildSeedUsers();
    const minimalRequests = SEED_REQUESTS.filter(
      (r) => r.code === 'WF-2026-101' || r.code === 'WF-2026-103'
    );
    const minimalRequestIds = new Set(minimalRequests.map((r) => r.id));
    const minimalAuditLogs = SEED_AUDIT_LOGS.filter((l) => minimalRequestIds.has(l.requestId));
    const minimalNotifications = SEED_NOTIFICATIONS.filter((n) => minimalRequestIds.has(n.requestId));

    if (seedUsers.length > 0) await cols.users.insertMany(structuredClone(seedUsers));
    if (minimalRequests.length > 0) await cols.requests.insertMany(structuredClone(minimalRequests));
    if (SEED_POLICIES.length > 0) await cols.policies.insertMany(structuredClone(SEED_POLICIES));
    if (minimalAuditLogs.length > 0) await cols.auditLogs.insertMany(structuredClone(minimalAuditLogs));
    if (minimalNotifications.length > 0) {
      await cols.notifications.insertMany(structuredClone(minimalNotifications));
    }
    if (SEED_BUDGETS.length > 0) await cols.budgets.insertMany(structuredClone(SEED_BUDGETS));
    if (SEED_VENDORS.length > 0) await cols.vendors.insertMany(structuredClone(SEED_VENDORS));
    await cols.settings.updateOne(
      { _id: 'workspace' },
      { $setOnInsert: { appliedFixIds: [], autoRedactContact: true } },
      { upsert: true }
    );
  }
}

export async function loadStore(): Promise<PersistedStore> {
  await connectDb();
  await seedEmptyCollections();

  const cols = getCollections();
  const [usersRaw, requestsRaw, policiesRaw, auditRaw, noticesRaw, budgetsRaw, vendorsRaw, settingsDoc] =
    await Promise.all([
      cols.users.find({}).toArray(),
      cols.requests.find({}).toArray(),
      cols.policies.find({}).toArray(),
      cols.auditLogs.find({}).toArray(),
      cols.notifications.find({}).toArray(),
      cols.budgets.find({}).toArray(),
      cols.vendors.find({}).toArray(),
      cols.settings.findOne({ _id: 'workspace' }),
    ]);

  const users = usersRaw.map(stripMongoId);
  const approvers = toApproverProfiles(users);

  return {
    users,
    requests: requestsRaw.map(stripMongoId),
    policies: policiesRaw.map(stripMongoId),
    auditLogs: auditRaw.map(stripMongoId),
    notifications: noticesRaw.map(stripMongoId),
    budgets: budgetsRaw.map(stripMongoId),
    vendors: vendorsRaw.map(stripMongoId),
    approvers,
    appliedFixIds: settingsDoc?.appliedFixIds ?? [],
    autoRedactContact:
      typeof settingsDoc?.autoRedactContact === 'boolean' ? settingsDoc.autoRedactContact : true,
  };
}

export async function saveStore(store: PersistedStore): Promise<void> {
  await connectDb();
  const cols = getCollections();

  // Sync approver availability/metadata updates back into the users collection
  const approverById = new Map(store.approvers.map((a) => [a.id, a]));
  const updatedUsers: UserDocument[] = store.users.map((u) => {
    if (u.roleKey !== 'approver') return u;
    const matched = approverById.get(u.id);
    if (!matched) return u;
    return {
      ...u,
      phone: matched.phone ?? u.phone,
      available: matched.available,
      unavailableReason: matched.unavailableReason,
      backupApproverId: matched.backupApproverId,
      maxApprovalLimitInr: matched.maxApprovalLimitInr,
    };
  });

  await Promise.all([
    (async () => {
      await cols.users.deleteMany({});
      if (updatedUsers.length > 0) await cols.users.insertMany(structuredClone(updatedUsers));
    })(),
    (async () => {
      await cols.requests.deleteMany({});
      if (store.requests.length > 0) await cols.requests.insertMany(structuredClone(store.requests));
    })(),
    (async () => {
      await cols.policies.deleteMany({});
      if (store.policies.length > 0) await cols.policies.insertMany(structuredClone(store.policies));
    })(),
    (async () => {
      await cols.auditLogs.deleteMany({});
      if (store.auditLogs.length > 0) await cols.auditLogs.insertMany(structuredClone(store.auditLogs));
    })(),
    (async () => {
      await cols.notifications.deleteMany({});
      if (store.notifications.length > 0) {
        await cols.notifications.insertMany(structuredClone(store.notifications));
      }
    })(),
    (async () => {
      await cols.budgets.deleteMany({});
      if (store.budgets.length > 0) await cols.budgets.insertMany(structuredClone(store.budgets));
    })(),
    (async () => {
      await cols.vendors.deleteMany({});
      if (store.vendors.length > 0) await cols.vendors.insertMany(structuredClone(store.vendors));
    })(),
    cols.settings.updateOne(
      { _id: 'workspace' },
      {
        $set: {
          appliedFixIds: store.appliedFixIds,
          autoRedactContact: store.autoRedactContact,
        },
      },
      { upsert: true }
    ),
  ]);
}

export async function resetStore(): Promise<PersistedStore> {
  await connectDb();
  const cols = getCollections();

  await Promise.all([
    cols.users.deleteMany({}),
    cols.requests.deleteMany({}),
    cols.policies.deleteMany({}),
    cols.auditLogs.deleteMany({}),
    cols.notifications.deleteMany({}),
    cols.budgets.deleteMany({}),
    cols.vendors.deleteMany({}),
    cols.settings.deleteMany({}),
  ]);

  await seedEmptyCollections();
  return loadStore();
}

export async function findUserForLogin(
  email: string,
  roleKey: 'employee' | 'approver' | 'admin'
): Promise<UserDocument | null> {
  await connectDb();
  await seedEmptyCollections();
  const cols = getCollections();
  const normalized = email.trim().toLowerCase();
  const users = await cols.users.find({ roleKey }).toArray();
  const matched = users.find((u) => u.email.toLowerCase() === normalized);
  return matched ? stripMongoId(matched) : null;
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
