import { MongoClient, type Collection, type Db } from 'mongodb';
import type {
  ApproverProfile,
  AuditLogEntry,
  BudgetAccount,
  NotificationRecord,
  PolicyRule,
  VendorRecord,
  WorkflowRequest,
} from '../src/shared/types';

export interface UserDocument {
  id: string;
  roleKey: 'employee' | 'approver' | 'admin';
  name: string;
  email: string;
  phone?: string;
  roleTitle: string;
  department: string;
  // Approver-specific fields (present when roleKey === 'approver')
  backupApproverId?: string | null;
  available?: boolean;
  unavailableReason?: string;
  maxApprovalLimitInr?: number;
}

export interface WorkspaceSettingsDocument {
  _id: string;
  appliedFixIds: string[];
  autoRedactContact: boolean;
}

const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/flowledger';

let client: MongoClient | null = null;
let dbInstance: Db | null = null;
let connectPromise: Promise<Db> | null = null;

export function getMongoUri(): string {
  return process.env.MONGODB_URI?.trim() || DEFAULT_MONGODB_URI;
}

export async function connectDb(): Promise<Db> {
  if (dbInstance) return dbInstance;
  if (connectPromise) return connectPromise;

  const uri = getMongoUri();
  connectPromise = (async () => {
    const nextClient = new MongoClient(uri, {
      serverSelectionTimeoutMS: 4000,
    });
    try {
      await nextClient.connect();
      const db = nextClient.db();
      await db.command({ ping: 1 });
      client = nextClient;
      dbInstance = db;
      return db;
    } catch (err) {
      await nextClient.close().catch(() => {});
      connectPromise = null;
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(
        `MongoDB is unavailable at "${uri}". Start your local MongoDB server (mongod) and try again. (${reason})`
      );
    }
  })();

  return connectPromise;
}

export function getDb(): Db {
  if (!dbInstance) {
    throw new Error('MongoDB connection has not been initialized. Call connectDb() first.');
  }
  return dbInstance;
}

export function getCollections(): {
  users: Collection<UserDocument>;
  requests: Collection<WorkflowRequest>;
  policies: Collection<PolicyRule>;
  auditLogs: Collection<AuditLogEntry>;
  notifications: Collection<NotificationRecord>;
  budgets: Collection<BudgetAccount>;
  vendors: Collection<VendorRecord>;
  settings: Collection<WorkspaceSettingsDocument>;
} {
  const db = getDb();
  return {
    users: db.collection<UserDocument>('users'),
    requests: db.collection<WorkflowRequest>('requests'),
    policies: db.collection<PolicyRule>('policies'),
    auditLogs: db.collection<AuditLogEntry>('auditLogs'),
    notifications: db.collection<NotificationRecord>('notifications'),
    budgets: db.collection<BudgetAccount>('budgets'),
    vendors: db.collection<VendorRecord>('vendors'),
    settings: db.collection<WorkspaceSettingsDocument>('settings'),
  };
}

export async function closeDb(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    dbInstance = null;
    connectPromise = null;
  }
}
