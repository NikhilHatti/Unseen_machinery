import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Cog,
  Eye,
  EyeOff,
  FileCheck2,
  Flag,
  Loader2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { ApproverProfile } from '../shared/types';

export type LoginRoleKey = 'employee' | 'approver' | 'admin';

export interface AuthenticatedUser {
  roleId: string;
  roleKey: LoginRoleKey;
  email: string;
  name: string;
  roleTitle: string;
  department: string;
  demoMode?: boolean;
}

const ROLE_DEPARTMENTS: Record<LoginRoleKey, Array<{ department: string; email: string }>> = {
  employee: [
    { department: 'Engineering', email: 'rohan.desai@meridian.in' },
    { department: 'Operations', email: 'imran.shaikh@meridian.in' },
    { department: 'Procurement', email: 'divya.bhat@meridian.in' },
    { department: 'IT', email: 'zoya.singh@meridian.in' },
  ],
  approver: [
    { department: 'Finance', email: 'lakshmi.iyer@meridian.in' },
    { department: 'Engineering', email: 'shweta.pawar@meridian.in' },
    { department: 'Operations', email: 'suresh.hegde@meridian.in' },
    { department: 'IT', email: 'priya.nair@meridian.in' },
    { department: 'Procurement', email: 'manjunath.gowda@meridian.in' },
    { department: 'HR', email: 'farhan.khan@meridian.in' },
  ],
  admin: [],
};

interface RoleConfig {
  key: LoginRoleKey;
  label: string;
  icon: typeof User;
  defaultEmail: string;
  hint: string;
}

const ROLE_CONFIGS: RoleConfig[] = [
  {
    key: 'employee',
    label: 'Employee',
    icon: User,
    defaultEmail: 'rohan.desai@meridian.in',
    hint: 'Submit and track Meridian Components requests',
  },
  {
    key: 'approver',
    label: 'Approver',
    icon: ClipboardCheck,
    defaultEmail: 'lakshmi.iyer@meridian.in',
    hint: 'Review and approve pending department steps',
  },
  {
    key: 'admin',
    label: 'Admin',
    icon: ShieldCheck,
    defaultEmail: 'arjun.mehta@meridian.in',
    hint: 'Manage policies, team, and audit logs',
  },
];

interface WorkflowStageCard {
  id: string;
  title: string;
  icon: typeof Send;
  offsetClass: string;
}

const WORKFLOW_STAGES: WorkflowStageCard[] = [
  {
    id: 'submitted',
    title: 'Request Submitted',
    icon: Send,
    offsetClass: '-translate-x-2',
  },
  {
    id: 'verified',
    title: 'Details Verified',
    icon: FileCheck2,
    offsetClass: 'translate-x-2',
  },
  {
    id: 'priority',
    title: 'Priority Assigned',
    icon: Flag,
    offsetClass: '-translate-x-1.5',
  },
  {
    id: 'pending',
    title: 'Approval Pending',
    icon: Clock,
    offsetClass: 'translate-x-2',
  },
  {
    id: 'approved',
    title: 'Request Approved',
    icon: CheckCircle2,
    offsetClass: '-translate-x-1',
  },
];

function StageCardItem({ stage }: { stage: WorkflowStageCard }) {
  const Icon = stage.icon;

  return (
    <div className={`w-full max-w-[330px] transition-transform ${stage.offsetClass}`}>
      <article className="flex items-center gap-4 rounded-2xl border border-white/85 border-b-[3px] border-b-slate-300/80 bg-white/75 px-5 py-5 backdrop-blur-xl shadow-[0_1px_0_rgba(255,255,255,0.95)_inset,0_14px_28px_-10px_rgba(16,24,40,0.10),0_4px_10px_-3px_rgba(16,24,40,0.06)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/90 hover:shadow-[0_1px_0_rgba(255,255,255,1)_inset,0_20px_32px_-12px_rgba(16,24,40,0.14),0_6px_12px_-3px_rgba(16,24,40,0.08)] sm:px-6 sm:py-6">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-200/80 border-b-2 border-b-blue-300/70 bg-blue-50/90 text-blue-700 shadow-[0_2px_6px_rgba(45,58,140,0.08)]">
          <Icon className="h-5 w-5" strokeWidth={1.9} />
        </div>
        <h3 className="text-base font-semibold tracking-tight text-slate-900">
          {stage.title}
        </h3>
      </article>
    </div>
  );
}

function VerticalConnector() {
  return (
    <div
      className="flex flex-col items-center py-1"
      aria-hidden="true"
    >
      <ChevronUp className="h-3.5 w-3.5 -mb-1 text-blue-700" strokeWidth={2.2} />
      <div className="h-7 w-px bg-slate-300" />
    </div>
  );
}

function WorkflowTrackGroup({ prefix }: { prefix: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-2">
      {WORKFLOW_STAGES.map((stage) => (
        <div key={`${prefix}-${stage.id}`} className="flex w-full flex-col items-center">
          <StageCardItem stage={stage} />
          <VerticalConnector />
        </div>
      ))}
    </div>
  );
}

export interface LoginViewProps {
  approvers: ApproverProfile[];
  onAuthenticated: (token: string, user: AuthenticatedUser) => void;
}

export function LoginView({ approvers, onAuthenticated }: LoginViewProps) {
  const [selectedRole, setSelectedRole] = useState<LoginRoleKey>('employee');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('Engineering');
  const [email, setEmail] = useState('rohan.desai@meridian.in');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const firstApproverEmail = useMemo(
    () =>
      approvers.find((a) => a.available && a.email.endsWith('@meridian.in'))?.email ??
      approvers.find((a) => a.available)?.email ??
      'lakshmi.iyer@meridian.in',
    [approvers]
  );

  const activeRoleConfig =
    ROLE_CONFIGS.find((r) => r.key === selectedRole) ?? ROLE_CONFIGS[0];

  const roleDepartments = ROLE_DEPARTMENTS[selectedRole];

  const demoEmailForRole = (role: LoginRoleKey, dept?: string) => {
    const list = ROLE_DEPARTMENTS[role];
    if (dept) {
      const match = list.find((d) => d.department === dept);
      if (match) return match.email;
    }
    if (role === 'approver' && !dept) return firstApproverEmail;
    if (role === 'admin') return 'arjun.mehta@meridian.in';
    return list[0]?.email ?? '';
  };

  const handleRoleSelect = (roleKey: LoginRoleKey) => {
    const nextDept = ROLE_DEPARTMENTS[roleKey][0]?.department ?? '';
    setSelectedRole(roleKey);
    setSelectedDepartment(nextDept);
    setError(null);
    setFieldErrors({});
    if (!emailTouched) {
      setEmail(demoEmailForRole(roleKey, nextDept));
    }
  };

  const handleDepartmentChange = (nextDept: string) => {
    setSelectedDepartment(nextDept);
    setError(null);
    if (!emailTouched) {
      setEmail(demoEmailForRole(selectedRole, nextDept));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    const nextFieldErrors: { email?: string; password?: string } = {};

    if (!trimmedEmail) {
      nextFieldErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextFieldErrors.email = 'Enter a valid email address.';
    }

    if (!trimmedPassword) {
      nextFieldErrors.password = 'Password is required.';
    } else if (trimmedPassword.length < 4) {
      nextFieldErrors.password = 'Password must be at least 4 characters.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(null);
      return;
    }

    setFieldErrors({});
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password: trimmedPassword,
          role: selectedRole,
          ...(selectedDepartment ? { department: selectedDepartment } : {}),
          demoMode,
        }),
      });

      const payload = await res.json();

      if (!res.ok) {
        setError(payload?.error || 'Sign in failed. Please check your details.');
        return;
      }

      onAuthenticated(payload.token as string, payload.user as AuthenticatedUser);
    } catch {
      setError('Unable to reach the server. Please verify the app is running.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-slate-50/85 text-slate-900 backdrop-blur-[1px] lg:h-screen lg:flex-row">
      {/* Left Column (40%): Continuous Vertical Workflow Animation */}
      <aside
        aria-label="Approval workflow stages"
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
        }}
        className="um-vertical-viewport relative z-10 order-2 hidden h-64 w-full shrink-0 overflow-hidden bg-transparent sm:flex sm:flex-col lg:order-1 lg:h-screen lg:w-[40%]"
      >
        <div className="um-vertical-track flex flex-col">
          <WorkflowTrackGroup prefix="track-a" />
          <div aria-hidden="true">
            <WorkflowTrackGroup prefix="track-b" />
          </div>
        </div>
      </aside>

      {/* Right Column (60%): Login Form */}
      <main className="relative z-10 order-1 flex flex-1 flex-col items-center justify-center bg-transparent px-6 py-10 sm:px-10 lg:order-2 lg:h-screen lg:w-[60%] lg:overflow-y-auto lg:px-16">
        <div className="w-full max-w-[560px]">
          {/* Brand Logo & Name */}
          <div className="mb-8 flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
              <Cog className="h-5 w-5" strokeWidth={1.9} />
            </div>
            <div>
              <p className="text-xl font-bold tracking-tight text-slate-900">
                Unseen Machinery
              </p>
              <p className="text-xs text-slate-500">
                Meridian Components Pvt Ltd · 120 employees · 7 departments
              </p>
            </div>
          </div>

          {/* Glass Login Card */}
          <div className="rounded-2xl border border-white/85 border-b-[3px] border-b-slate-300/80 bg-white/75 p-8 backdrop-blur-xl shadow-[0_1px_0_rgba(255,255,255,0.95)_inset,0_20px_48px_-14px_rgba(16,24,40,0.12)] sm:p-12">
            <h1 className="text-[26px] font-bold tracking-tight text-slate-900">
              Welcome back
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              Sign in to manage your requests.
            </p>

            {/* Compact Selectable Role Cards */}
            <div className="mt-7">
              <span className="mb-2.5 block text-xs font-semibold text-slate-700">
                Role
              </span>
              <div
                className="grid grid-cols-3 gap-3"
                role="radiogroup"
                aria-label="Select account role"
              >
                {ROLE_CONFIGS.map((role) => {
                  const Icon = role.icon;
                  const active = selectedRole === role.key;
                  return (
                    <button
                      key={role.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleRoleSelect(role.key)}
                      className={`flex flex-col items-center justify-center gap-2 rounded-xl border px-3 py-3.5 text-center backdrop-blur-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1 ${
                        active
                          ? 'border-blue-700 bg-blue-50/85 text-slate-900 shadow-sm'
                          : 'border-slate-200/90 bg-white/70 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`h-[18px] w-[18px] ${
                          active ? 'text-blue-700' : 'text-slate-400'
                        }`}
                        strokeWidth={1.9}
                      />
                      <span className="text-xs font-semibold">{role.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-slate-500">
                {activeRoleConfig.hint}
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              {roleDepartments.length > 0 && (
                <div>
                  <label
                    htmlFor="login-department"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Department
                  </label>
                  <select
                    id="login-department"
                    value={selectedDepartment}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-3 text-sm font-medium text-slate-900 backdrop-blur-sm transition-colors focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                  >
                    {roleDepartments.map((item) => (
                      <option key={item.department} value={item.department}>
                        {item.department}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmailTouched(true);
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                      if (error) setError(null);
                    }}
                    placeholder={demoEmailForRole(selectedRole, selectedDepartment)}
                    aria-invalid={Boolean(fieldErrors.email)}
                    className={`w-full rounded-xl border bg-white/85 py-3 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 backdrop-blur-sm transition-colors focus:bg-white focus:outline-none focus:ring-2 ${
                      fieldErrors.email
                        ? 'border-red-600 focus:border-red-600 focus:ring-red-600/15'
                        : 'border-slate-200 focus:border-blue-700 focus:ring-blue-700/15'
                    }`}
                  />
                </div>
                {fieldErrors.email && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          password: undefined,
                        }));
                      }
                      if (error) setError(null);
                    }}
                    placeholder="Enter password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    className={`w-full rounded-xl border bg-white/85 py-3 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 backdrop-blur-sm transition-colors focus:bg-white focus:outline-none focus:ring-2 ${
                      fieldErrors.password
                        ? 'border-red-600 focus:border-red-600 focus:ring-red-600/15'
                        : 'border-slate-200 focus:border-blue-700 focus:ring-blue-700/15'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-red-900"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {/* Helpful offline demo account reference & separate Demo Mode toggle */}
            <div className="mt-6 space-y-2.5 border-t border-slate-200/80 pt-4 text-[11px] text-slate-500">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">
                  Demo email:{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(demoEmailForRole(selectedRole, selectedDepartment));
                      setEmailTouched(false);
                      setError(null);
                    }}
                    className="font-mono font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-blue-700"
                  >
                    {demoEmailForRole(selectedRole, selectedDepartment)}
                  </button>
                </span>
                <span className="shrink-0 text-slate-400">4+ char pass</span>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-600">
                <input
                  type="checkbox"
                  checked={demoMode}
                  onChange={(e) => setDemoMode(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <span>Judging Demo Mode (enables role switcher after sign-in)</span>
              </label>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] text-slate-500">
            Roles are verified by the workflow server on sign-in.
          </p>
        </div>
      </main>
    </div>
  );
}
