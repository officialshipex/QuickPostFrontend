import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/layout/AdminLayout';
import { useAdminTab } from '../../context/AdminUserContext';
import { apiClient } from '../../services/apiClient';
import { Toast } from '../../components/ui/Toast';
import { useToast } from '../../hooks/useToast';
import { TableLoader } from '../../components/ui/TableLoader';
import { getToken, setToken } from '../../utils/session';
import { modeUrl } from '../../utils/shippingMode';
import {
  PERM_TYPES, modulesFor, emptyAccessRights, toFormRights, toStoredRights, hasPermission, hasAnyView, rightsBeyond, SALES_NOT_GRANTABLE,
  type AccessRights, type PanelType, type PermKey,
} from '../../utils/permissions';
import { isHrTeam, isKamTeam, rememberHrEmail, rememberKamEmail } from '../../utils/kamTeam';
import {
  Users, Plus, X, Edit2, Trash2,
  AlertCircle, RefreshCcw, Shield, Lock, Copy, Check,
  Search, User, Mail, Phone, Briefcase, KeyRound, EyeOff, Eye, Activity, CalendarDays, Settings2, Hash,
  UserCheck, UserX, Link2, type LucideIcon,
  LogIn,
} from 'lucide-react';

// Permission modules (one per sidebar item) live in utils/permissions.ts, shared with the sidebar
// and the route guard.
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ─── Types ────────────────────────────────────────────────────────────────────

interface Employee {
  _id: string;
  fullName: string;
  email: string;
  contactNumber: string;
  role: string;
  employeeId: string;
  isEmpActive: boolean;
  isAdmin: boolean;
  adminTab: boolean;
  parentType: 'admin' | 'user';
  accessRights: Record<string, any>;
  createdAt: string;
  /** Admin-panel employees: 'sales' gets the Sales Dashboard */
  team?: 'operations' | 'sales' | 'kam' | 'hr';
  /** Support tickets: 'desk' sees every ticket (default), 'tech' only the tickets moved to the Tech team */
  supportRole?: 'desk' | 'tech';
  /** Sales people: the code sellers register with */
  referralCode?: string;
}

/** What the admin hands a newly created sales person */
interface SalesCredentials { fullName: string; email: string; password: string; referralCode?: string; emailed?: boolean }

// ─── Permission Matrix ────────────────────────────────────────────────────────

interface PermissionMatrixProps {
  accessRights: AccessRights;
  onChange: (rights: AccessRights) => void;
  panel: PanelType;
  /** An employee managing employees (HR): only the rights they hold themselves can be switched on */
  grantable?: (moduleKey: string, perm: PermKey) => boolean;
  /** A sales person: their Sales Dashboard is always on; Employees / Sales Management can't be given to them */
  salesPerson?: boolean;
}

function PermissionMatrix({ accessRights, onChange, panel, grantable, salesPerson }: PermissionMatrixProps) {
  // a sales person: never Employees / Sales Management; anyone else: no "Sales Dashboard" (it is a sales person's own panel)
  const modules = modulesFor(panel).filter(m => (salesPerson ? !SALES_NOT_GRANTABLE.includes(m.key) : m.key !== 'sales'));

  const toggle = (moduleKey: string, perm: PermKey) => {
    const current = accessRights[moduleKey] || { view: false, edit: false, delete: false };
    const next = { ...current, [perm]: !current[perm] };

    // If disabling view, also disable edit and delete
    if (perm === 'view' && !next.view) {
      next.edit = false;
      next.delete = false;
    }
    // If enabling edit or delete, also enable view
    if ((perm === 'edit' || perm === 'delete') && next[perm]) {
      next.view = true;
    }

    onChange({ ...accessRights, [moduleKey]: next });
  };

  return (
    <div className="border border-[#E2E8F0] rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="grid grid-cols-[1fr_auto_auto_auto] bg-[#F8FAFC] border-b border-[#E2E8F0]">
        <div className="px-3 sm:px-4 py-2.5 text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">Module</div>
        {PERM_TYPES.map(p => (
          <div key={p.key} className="w-[52px] sm:w-[72px] text-center px-1 sm:px-2 py-2.5 text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">{p.label}</div>
        ))}
      </div>

      {/* Rows */}
      {modules.map((mod, i) => {
        const rights = accessRights[mod.key] || { view: false, edit: false, delete: false };
        const startsSection = i === 0 || modules[i - 1].section !== mod.section;
        return (
          <React.Fragment key={mod.key}>
          {startsSection && (
            <div className="px-4 py-2 bg-[#F0FDF4] text-[11px] font-bold text-[#00A86B] uppercase tracking-wider border-b border-[#E2E8F0]/70">
              {mod.section}
            </div>
          )}
          <div className="grid grid-cols-[1fr_auto_auto_auto] items-center border-b border-[#F1F5F9] last:border-0 bg-white hover:bg-[#FAFCFB] transition-colors">
            <div className="px-3 sm:px-4 py-3 min-w-0">
              <div className="text-[13px] font-semibold text-[#0F172A]">{mod.label}</div>
              <div className="text-[11.5px] text-[#94A3B8] mt-0.5">{mod.desc}</div>
            </div>
            {PERM_TYPES.map(p => {
              // a sales person's own Sales Dashboard: always on, nothing to change
              const ownSalesDashboard = !!salesPerson && mod.key === 'sales';
              const checked = ownSalesDashboard ? p.key === 'view' : rights[p.key] === true;
              // not held by the person giving it (HR): can't be switched on (switching off is always fine)
              const notHeld = !ownSalesDashboard && !!grantable && !checked && !grantable(mod.key, p.key);
              const disabled = ownSalesDashboard || ((p.key === 'edit' || p.key === 'delete') && !rights.view) || notHeld;
              if ((ownSalesDashboard && p.key !== 'view') || (mod.viewOnly && p.key !== 'view') || (mod.noDelete && p.key === 'delete')) {
                return <div key={p.key} className="w-[52px] sm:w-[72px] flex justify-center items-center py-3 text-[13px] text-[#CBD5E1]" aria-label="Not applicable">—</div>;
              }
              return (
                <div key={p.key} className="w-[52px] sm:w-[72px] flex justify-center items-center py-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-label={`${mod.label} — ${p.label}`}
                    onClick={() => !disabled && toggle(mod.key, p.key)}
                    disabled={disabled}
                    title={ownSalesDashboard ? 'Every sales person has their own Sales Dashboard' : notHeld ? "You don't have this access yourself, so you can't give it" : undefined}
                    className={`w-[22px] h-[22px] rounded-md border-2 flex items-center justify-center transition-all ${
                      checked
                        ? `bg-[#00A86B] border-[#00A86B] shadow-[0_1px_4px_rgba(0,168,107,0.35)] ${ownSalesDashboard ? 'cursor-not-allowed opacity-70' : ''}`
                        : disabled
                        ? 'bg-[#F1F5F9] border-[#E2E8F0] cursor-not-allowed opacity-50'
                        : 'bg-white border-[#CBD5E1] hover:border-[#00A86B]'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
                  </button>
                </div>
              );
            })}
          </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ─── Add / Edit Modal ─────────────────────────────────────────────────────────

interface EmployeeModalProps {
  employee?: Employee | null;
  onClose: () => void;
  onSaved: (emp: Employee, credentials?: SalesCredentials) => void;
  panel: PanelType;
}

function EmployeeModal({ employee, onClose, onSaved, panel }: EmployeeModalProps) {
  const isAdminView = panel === 'admin';
  const isEdit = !!employee;
  // An employee given "Employees" (e.g. HR) can only switch on access they hold themselves
  const { isEmployee: viewerIsEmployee, employeeAccessRights: myRights } = useAdminTab();
  const grantable = viewerIsEmployee ? (key: string, perm: PermKey) => hasPermission(myRights, key, perm) : undefined;

  const [fullName, setFullName]     = useState(employee?.fullName || '');
  const [email, setEmail]           = useState(employee?.email || '');
  const [contactNumber, setContact] = useState(employee?.contactNumber || '');
  const [role, setRole]             = useState(employee?.role || '');
  const [team, setTeam]             = useState<'operations' | 'sales' | 'kam' | 'hr'>(isKamTeam(employee?.team, employee?.email) ? 'kam' : isHrTeam(employee?.team, employee?.email) ? 'hr' : employee?.team || 'operations');
  const [supportRole, setSupportRole] = useState<'desk' | 'tech'>(employee?.supportRole === 'tech' ? 'tech' : 'desk');
  const [password, setPassword]     = useState('');
  // Sales hires: offer letter details (editable later in Sales Management) and whether to email the login
  const [joiningDate, setJoiningDate] = useState('');
  const [monthlyCtc, setMonthlyCtc]   = useState('');
  const [location, setLocation]       = useState('');
  const [sendCredentials, setSendCredentials] = useState(true);
  const isSales = isAdminView && team === 'sales';
  const salesOffer = { joiningDate: joiningDate || undefined, monthlyCtc: monthlyCtc === '' ? undefined : Number(monthlyCtc), location: location.trim() || undefined };
  // Stored rights -> catalog shape (an employee saved before the per-item keys keeps what they had)
  const [accessRights, setAccessRights] = useState<AccessRights>(() =>
    employee?.accessRights ? toFormRights(employee.accessRights, panel) : emptyAccessRights(panel)
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Lock body scroll while modal is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !contactNumber.trim() || !role.trim()) {
      setError('Name, email, phone and role are required.');
      return;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!isEdit && !password) {
      setError('Password is required for new employees.');
      return;
    }
    if (password && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setSubmitting(true);
    setError('');
    // Item rights + the coarse group rights the server's write guard reads. A sales person: their Sales Dashboard
    // always, never Employees / Sales Management (the server applies the same rule).
    const formRights: AccessRights = isSales
      ? { ...Object.fromEntries(Object.entries(accessRights).filter(([k]) => !SALES_NOT_GRANTABLE.includes(k))), sales: { view: true, edit: false, delete: false } }
      : { ...accessRights, sales: { view: false, edit: false, delete: false } }; // operations: no Sales Dashboard (see PermissionMatrix)
    const storedRights = toStoredRights(formRights, panel);
    try {
      if (isEdit) {
        const body: any = { fullName: fullName.trim(), contactNumber: contactNumber.trim(), role: role.trim(), accessRights: storedRights, mode: panel, ...(isAdminView ? { team, supportRole: isSales ? 'desk' : supportRole } : {}), ...(isSales ? { salesOffer } : {}) };
        if (password) body.password = password;
        const res = await apiClient.put(`/staffRole/updateRole/${employee!._id}`, body);
        if (isAdminView) { rememberKamEmail(employee?.email, team === 'kam'); rememberHrEmail(employee?.email, team === 'hr'); }
        onSaved(res.data.updatedRole);
      } else {
        // `mode` tells the server which panel's employee this is (an admin works in both panels)
        const res = await apiClient.post('/staffRole/createRole', {
          fullName: fullName.trim(), email: email.trim(), contactNumber: contactNumber.trim(),
          password, role: role.trim(), accessRights: storedRights, mode: panel, ...(isAdminView ? { team, supportRole: isSales ? 'desk' : supportRole } : {}),
          ...(isSales ? { salesOffer, sendCredentials, loginUrl: `${window.location.origin}/employee-login` } : {}),
        });
        const user = res.data.data.user;
        if (isAdminView) { rememberKamEmail(email, team === 'kam'); rememberHrEmail(email, team === 'hr'); }
        onSaved(user as any, isSales ? { fullName: fullName.trim(), email: email.trim().toLowerCase(), password, referralCode: user.referralCode, emailed: res.data.data.emailed } : undefined);
      }
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to save employee.');
    } finally {
      setSubmitting(false);
    }
  };

  const shownModules = modulesFor(panel).filter(m => (isSales ? !SALES_NOT_GRANTABLE.includes(m.key) : m.key !== 'sales'));
  const granted = shownModules.filter(m => (isSales && m.key === 'sales') || accessRights[m.key]?.view).length;
  const total = shownModules.length;
  const fieldCls = 'w-full h-10 pl-10 pr-4 bg-white border border-[#E2E8F0] rounded-full text-[13px] font-medium text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none focus:border-[#00A86B] focus:ring-1 focus:ring-[#00A86B] transition-colors disabled:bg-[#F8FAFC] disabled:text-[#94A3B8]';
  const iconCls = 'absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8] pointer-events-none';
  const labelCls = 'block text-[12px] font-semibold text-[#475569] mb-1.5';
  const field = (label: string, icon: LucideIcon, input: React.ReactNode, hint?: string, full?: boolean) => {
    const Icon = icon;
    return (
      <div className={full ? 'sm:col-span-2' : ''}>
        <label className={labelCls}>{label}</label>
        <div className="relative">
          <Icon className={iconCls} />
          {input}
        </div>
        {hint && <p className="text-[11.5px] text-[#94A3B8] mt-1.5 pl-1">{hint}</p>}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[200] overflow-y-auto">
      <div className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm" onClick={onClose} />
      <div className="flex min-h-full items-end sm:items-start justify-center p-0 sm:p-4 sm:pt-10">
      <div className="relative bg-white rounded-t-2xl sm:rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.35)] w-full max-w-3xl z-10 mb-0 sm:mb-8 flex flex-col max-h-[92vh] sm:max-h-[calc(100vh-5rem)]">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center shrink-0">
              {isEdit ? <Edit2 className="w-[18px] h-[18px]" /> : <Users className="w-[18px] h-[18px]" />}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-bold text-[#0F172A]">{isEdit ? 'Edit Employee' : 'Add Employee'}</h2>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${isAdminView ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-700'}`}>
                  {isAdminView ? 'Admin Panel' : 'User Panel'}
                </span>
              </div>
              <p className="text-[12px] text-[#64748B] truncate">{isEdit ? `Update ${employee?.fullName || 'this employee'}'s details and access.` : 'Invite a team member and choose exactly what they can access.'}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {error && (
              <div className="flex items-start gap-2 px-3.5 py-2.5 bg-red-50 border border-red-100 text-red-600 rounded-xl text-[12.5px] font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
              </div>
            )}

            {/* Basic info */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <User className="w-4 h-4 text-[#00A86B]" />
                <h3 className="text-[13px] font-bold text-[#0F172A]">Employee details</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {field('Full Name *', User,
                  <input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="John Doe" className={fieldCls} />)}
                {field('Email *', Mail,
                  <input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="john@company.com" disabled={isEdit} className={fieldCls} />,
                  isEdit ? "Email can't be changed." : 'Used to sign in to the employee portal.')}
                {field('Phone *', Phone,
                  <input value={contactNumber} onChange={e => setContact(e.target.value)} placeholder="9876543210" inputMode="tel" className={fieldCls} />)}
                {field('Role / Designation *', Briefcase,
                  <input value={role} onChange={e => setRole(e.target.value)} placeholder="e.g. Support Executive" className={fieldCls} />)}
                {field(isEdit ? 'Password' : 'Password *', KeyRound,
                  <>
                    <input value={password} onChange={e => setPassword(e.target.value)} type={showPassword ? 'text' : 'password'} placeholder="Min. 8 characters"
                      autoComplete="new-password" className={`${fieldCls} pr-11`} />
                    <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F1F5F9]">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </>,
                  isEdit ? 'Leave blank to keep the current password.' : `At least ${MIN_PASSWORD_LENGTH} characters.`, true)}
                {isAdminView && (
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Team</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {([
                        { key: 'operations', title: 'Operations', hint: 'Orders, NDR, finance, support…' },
                        { key: 'sales', title: 'Sales', hint: 'Own Sales Dashboard (referral code, KYC, offer letter, commission) + any modules you tick below' },
                        // TODO(backend): accept team 'kam' on staffRole create/update (Key Account Manager); access is the modules ticked below
                        { key: 'kam', title: 'KAM', hint: 'Key Account Manager: looks after assigned sellers, with the modules you tick below' },
                        // TODO(backend): accept team 'hr' on staffRole create/update; HR keeps the modules ticked below plus the HR panel
                        { key: 'hr', title: 'HR', hint: 'Recruitment: job openings, candidates, interviews, offers and onboarding + any modules you tick below' },
                      ] as const).map(t => {
                        const on = team === t.key;
                        return (
                          <button key={t.key} type="button" role="radio" aria-checked={on}
                            onClick={() => {
                              setTeam(t.key);
                              // Sales employees always get the Sales Dashboard; other modules stay as chosen.
                              if (t.key === 'sales') setAccessRights(r => ({ ...r, sales: { ...(r.sales || { edit: false, delete: false }), view: true } }));
                            }}
                            className={`text-left rounded-xl border px-3.5 py-2.5 transition-colors ${on ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
                            <div className={`text-[13px] font-semibold ${on ? 'text-[#00A86B]' : 'text-[#0F172A]'}`}>{t.title}</div>
                            <div className="text-[11.5px] text-[#64748B] mt-0.5">{t.hint}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {isAdminView && !isSales && (
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Support tickets</label>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { key: 'desk', title: 'Support desk', hint: 'Sees every ticket and moves the technical ones to the Tech team' },
                        { key: 'tech', title: 'Tech team', hint: 'Sees only the tickets moved to Tech, replies to the seller, sends them back' },
                      ] as const).map(t => {
                        const on = supportRole === t.key;
                        return (
                          <button key={t.key} type="button" role="radio" aria-checked={on} onClick={() => setSupportRole(t.key)}
                            className={`text-left rounded-xl border px-3.5 py-2.5 transition-colors ${on ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
                            <div className={`text-[13px] font-semibold ${on ? 'text-[#00A86B]' : 'text-[#0F172A]'}`}>{t.title}</div>
                            <div className="text-[11.5px] text-[#64748B] mt-0.5">{t.hint}</div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11.5px] text-[#94A3B8] mt-1.5">Tick Support Tickets (View + Edit) below so they can open the Support page.</p>
                  </div>
                )}
                {isSales && (
                  <div className="sm:col-span-2 rounded-xl border border-[#DCFCE7] bg-[#F0FDF4]/60 p-3.5 space-y-3">
                    <div className="text-[12.5px] text-[#475569]">
                      {isEdit && employee?.referralCode ? <>Referral code <b className="font-mono text-[#0F172A]">{employee.referralCode}</b>. </> : 'A referral code is created for them. '}
                      After signing in they complete their KYC; the offer letter is issued once it is verified. {isEdit ? 'Leave the fields below empty to keep what is saved (all of it is editable in Sales Management).' : 'You can change these later in Sales Management.'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {field('Joining date', CalendarDays, <input type="date" value={joiningDate} onChange={e => setJoiningDate(e.target.value)} className={fieldCls} />)}
                      {field('Monthly CTC (₹)', Hash, <input type="number" min={0} value={monthlyCtc} onChange={e => setMonthlyCtc(e.target.value)} placeholder="Optional" className={fieldCls} />)}
                      {field('Work location', Briefcase, <input value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Pune" className={fieldCls} />)}
                    </div>
                    {!isEdit && (
                      <label className="flex items-center gap-2 text-[12.5px] text-[#475569] cursor-pointer">
                        <input type="checkbox" checked={sendCredentials} onChange={e => setSendCredentials(e.target.checked)} className="h-4 w-4 accent-[#00A86B]" />
                        Email the login details (and referral code) to the sales person
                      </label>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Permission Matrix — a sales person: their Sales Dashboard is fixed, the other modules are extra */}
            <section>
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#00A86B]" />
                  <h3 className="text-[13px] font-bold text-[#0F172A]">Module permissions</h3>
                </div>
                <span className="text-[11.5px] font-semibold text-[#00A86B] bg-[#F0FDF4] border border-[#DCFCE7] px-2.5 py-0.5 rounded-full tabular-nums">{granted}/{total} modules</span>
              </div>
              <p className="text-[12px] text-[#64748B] mb-3">
                {isSales
                  ? 'They always have their own Sales Dashboard, Tasks and Rate Comparison. Tick any other modules (e.g. Orders, NDR) they should also work in — leave everything else empty for a sales-only account. Employees and Sales Management can\'t be given to a sales person.'
                  : isAdminView
                  ? 'The employee only sees the modules you give View access to — everything else is hidden from their sidebar.'
                  : 'The employee sees every menu item; items without View access are locked and show a "no access" message when clicked.'}
              </p>
              {grantable && (
                <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 mb-3">
                  You can only give access you have yourself — the other boxes are locked. Everything you change here is recorded in the Audit Logs.
                </p>
              )}
              <PermissionMatrix accessRights={accessRights} onChange={setAccessRights} panel={panel} grantable={grantable} salesPerson={isSales} />
            </section>
          </div>

          {/* Footer */}
          <div className="shrink-0 px-6 py-3.5 border-t border-[#F1F5F9] flex items-center justify-end gap-3 bg-white rounded-b-2xl">
            <button type="button" onClick={onClose}
              className="h-10 px-5 rounded-full border border-[#E2E8F0] text-[#475569] text-[13px] font-semibold hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={submitting}
              className="h-10 px-6 rounded-full bg-[#00A86B] text-white text-[13px] font-semibold shadow-sm hover:bg-[#009B63] disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
              {submitting && (
                <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              {submitting ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Employee'}
            </button>
          </div>
        </form>
      </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

function formatDate(iso: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function AdminRoles() {
  const { isEmployee, isAdmin, employeeAccessRights: myRights, employeeId: myEmployeeId } = useAdminTab();
  const [loginAsId, setLoginAsId] = useState('');
  // Like "login as user": same tab, and "Return to admin" in the header comes back.
  const loginAs = async (emp: { _id: string }) => {
    setLoginAsId(emp._id);
    try {
      const res = await apiClient.post(`/staffRole/loginAs/${emp._id}`);
      const current = getToken();
      if (current) localStorage.setItem('admin_token_backup', current);
      setToken(res.data.token);
      const e = res.data.employee || {};
      const page = e.team === 'sales' ? '/admin/sales' : isKamTeam(e.team, e.email || (emp as { email?: string }).email) ? '/admin/kam/dashboard' : isHrTeam(e.team, e.email || (emp as { email?: string }).email) ? '/admin/hr/dashboard' : e.parentType === 'user' ? '/user/dashboard' : '/admin/dashboard';
      window.location.href = modeUrl(e.mode === 'cargo' ? 'cargo' : 'b2c', page);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Could not sign in as this employee. Please try again.');
      setLoginAsId('');
    }
  };
  const location = useLocation();
  // URL path is the authoritative signal — the admin/adminTab flags come from async state and can lag
  const isUserPanel = location.pathname.startsWith('/user/');
  const panel: PanelType = isUserPanel ? 'user' : 'admin';

  const [employees, setEmployees]         = useState<Employee[]>([]);
  const [loading, setLoading]             = useState(true);
  const [showModal, setShowModal]         = useState(false);
  const [editEmployee, setEditEmployee]   = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget]   = useState<Employee | null>(null);
  const [togglingId, setTogglingId]       = useState<string | null>(null);
  const [deletingId, setDeletingId]       = useState<string | null>(null);
  const { toast, showToast, closeToast } = useToast();
  const [searchTerm, setSearchTerm]       = useState('');
  const [copied, setCopied]               = useState(false);
  const [credentials, setCredentials]     = useState<SalesCredentials | null>(null);

  const employeeLoginUrl = `${window.location.origin}/employee-login`;

  const copyLoginUrl = () => {
    navigator.clipboard.writeText(employeeLoginUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Lock body scroll whenever any modal is open
  useEffect(() => {
    const anyOpen = showModal || !!deleteTarget;
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [showModal, deleteTarget]);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      // Use URL path as source of truth — never stale unlike isAdminView (which is async)
      const url = isUserPanel ? '/staffRole?mode=user' : '/staffRole';
      const res = await apiClient.get(url);
      setEmployees(Array.isArray(res.data) ? res.data : []);
    } catch {
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, [isUserPanel]);

  useEffect(() => { fetchEmployees(); }, [fetchEmployees]);

  const handleToggleStatus = async (emp: Employee) => {
    setTogglingId(emp._id);
    try {
      await apiClient.patch(`/staffRole/toggleStatus/${emp._id}`);
      setEmployees(prev => prev.map(e => e._id === emp._id ? { ...e, isEmpActive: !e.isEmpActive } : e));
      showToast('success', `Employee ${emp.isEmpActive ? 'deactivated' : 'activated'} successfully`);
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      showToast('error', err?.response?.data?.message || 'Failed to update status');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget._id);
    try {
      await apiClient.delete(`/staffRole/deleteRole/${deleteTarget._id}`);
      setEmployees(prev => prev.filter(e => e._id !== deleteTarget._id));
      showToast('success', 'Employee deleted successfully');
      setDeleteTarget(null);
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      showToast('error', err?.response?.data?.message || 'Failed to delete employee');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaved = (_emp: Employee, creds?: SalesCredentials) => {
    showToast('success', editEmployee ? 'Employee updated' : 'Employee created successfully');
    setEditEmployee(null);
    setShowModal(false);
    if (creds) setCredentials(creds);
    fetchEmployees();
  };

  const filtered = employees.filter(e => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return e.fullName.toLowerCase().includes(q) || e.email.toLowerCase().includes(q) || e.role.toLowerCase().includes(q) || e.employeeId.toLowerCase().includes(q);
  });

  const moduleCount = modulesFor(panel).length;
  const permittedCount = (emp: Employee) =>
    modulesFor(panel).filter(m => hasPermission(emp.accessRights, m.key, 'view')).length;
  const activeCount = employees.filter(e => e.isEmpActive).length;
  const stats: { label: string; value: number; icon: LucideIcon; tone: string }[] = [
    { label: 'Total Employees', value: employees.length, icon: Users, tone: 'bg-[#F1F5F9] text-[#475569]' },
    { label: 'Active', value: activeCount, icon: UserCheck, tone: 'bg-emerald-50 text-emerald-600' },
    { label: 'Inactive', value: employees.length - activeCount, icon: UserX, tone: 'bg-red-50 text-red-500' },
    { label: 'Roles', value: new Set(employees.map(e => e.role.trim().toLowerCase()).filter(Boolean)).size, icon: Briefcase, tone: 'bg-sky-50 text-sky-600' },
  ];
  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const softCard = 'bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)]';

  // The owner manages everyone. An admin-panel employee given "Employees" (e.g. HR): View = see the list,
  // Edit = add / change / activate, Delete = remove; never their own account, nor anyone holding access they
  // don't have (the backend enforces the same, and records everything in the Audit Logs).
  const staffManager = isEmployee && !isUserPanel && hasAnyView(myRights, 'employees');
  const canEdit = !isEmployee || hasPermission(myRights, 'employees', 'edit');
  const canDelete = !isEmployee || hasPermission(myRights, 'employees', 'delete');
  // (a sales person's own Sales Dashboard doesn't count, the other modules they were given do)
  const canChange = (emp: Employee) => {
    if (!isEmployee) return true;
    if (emp.employeeId === myEmployeeId) return false;
    const theirs = emp.team === 'sales' ? { ...emp.accessRights, sales: undefined } : emp.accessRights;
    return rightsBeyond(myRights, theirs, panel).length === 0;
  };
  const whyLocked = (emp: Employee) =>
    emp.employeeId === myEmployeeId ? 'Your own account: ask the admin to change it' : 'This employee has access you don\'t have: only the admin can change them';

  // Other employees (and a merchant's staff) cannot manage employees
  if (isEmployee && !staffManager) {
    return (
      <AdminLayout>
        <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
          <Lock className="w-12 h-12 text-[#E2E8F0]" />
          <h2 className="text-lg font-bold text-[#0F172A]">Access Restricted</h2>
          <p className="text-sm text-[#64748B]">You don't have permission to manage employees.</p>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <Toast toast={toast} onClose={closeToast} />

      <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-[#F8FAFC] overflow-y-auto">
        <div className="px-4 md:px-6 pt-5 pb-6 flex flex-col gap-5">
          {/* Title */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="hidden md:flex w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#00A86B] items-center justify-center shrink-0"><Users className="w-5 h-5" /></span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-[20px] md:text-[18px] font-bold text-[#0F172A] leading-tight">Employees</h1>
                  <span className={`hidden md:inline text-[10px] font-semibold px-2 py-0.5 rounded-full ${isUserPanel ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-600'}`}>
                    {isUserPanel ? 'Your Panel Employees' : 'Admin Panel Employees'}
                  </span>
                </div>
                <p className="hidden md:block text-[12.5px] text-[#64748B]">Give your team access with role-based permissions.</p>
                <p className="md:hidden mt-0.5 text-[12px] text-[#64748B]">Role-based access for your team</p>
              </div>
            </div>
            {canEdit && (
            <button
              onClick={() => { setEditEmployee(null); setShowModal(true); }}
              className="shrink-0 h-9 pl-3 pr-3.5 md:h-10 md:px-5 rounded-full bg-[#00A86B] text-white text-[13px] font-semibold shadow-sm hover:bg-[#009B63] active:bg-[#009B63] flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} /> <span className="md:hidden">Add</span><span className="hidden md:inline">Add Employee</span>
            </button>
            )}
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            {stats.map(st => (
              <div key={st.label} className={`${softCard} px-3.5 py-3 md:px-4 md:py-3.5 flex items-center justify-between gap-2 md:gap-3`}>
                <div className="min-w-0">
                  <div className="text-[11.5px] md:text-[12px] font-medium text-[#64748B] leading-tight md:truncate">{st.label}</div>
                  <div className="text-[20px] md:text-[22px] font-bold text-[#0F172A] tabular-nums leading-tight mt-0.5">{loading ? '—' : st.value}</div>
                </div>
                <span className={`w-9 h-9 md:w-10 md:h-10 rounded-xl flex items-center justify-center shrink-0 ${st.tone}`}><st.icon className="w-[18px] h-[18px] md:w-5 md:h-5" /></span>
              </div>
            ))}
          </div>

          {/* Employee login link */}
          <div className={`${softCard} px-4 py-3.5 flex flex-col md:flex-row md:items-center gap-3`}>
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-xl bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center shrink-0"><Link2 className="w-[18px] h-[18px]" /></span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-[#0F172A]">Employee login link</div>
                <div className="text-[12px] text-[#64748B]">Share this link with your employees to sign in.</div>
              </div>
            </div>
            <div className="flex items-center gap-2 md:w-[440px] max-w-full">
              <span className="flex-1 min-w-0 h-10 px-4 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] flex items-center text-[12.5px] text-[#0F172A] font-mono truncate">{employeeLoginUrl}</span>
              <button
                onClick={copyLoginUrl}
                className={`shrink-0 h-10 px-4 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors ${copied ? 'bg-[#F0FDF4] text-[#00A86B] border border-[#BBF7D0]' : 'border border-[#00A86B] text-[#00A86B] hover:bg-[#F0FDF4]'}`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>

          {/* Table card */}
          <div className={`${softCard} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#F1F5F9]">
              <div className="text-[13px] font-semibold text-[#0F172A]">
                All employees <span className="text-[#94A3B8] font-medium tabular-nums">({filtered.length})</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-none sm:w-[240px] sm:max-w-[60vw]">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8] pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search name, email, role or ID"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="w-full h-9 pl-10 pr-4 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-1 focus:ring-[#00A86B] transition-colors"
                  />
                </div>
                <button
                  onClick={fetchEmployees}
                  aria-label="Refresh"
                  title="Refresh"
                  className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#00A86B] transition-colors"
                >
                  <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="relative overflow-x-auto min-h-[220px]">
              {loading && <TableLoader />}
              {!loading && filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 gap-2 text-center px-4">
                  <span className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center"><Users className="w-6 h-6 text-[#94A3B8]" /></span>
                  <p className="text-[13px] font-semibold text-[#0F172A]">{searchTerm ? 'No employees match your search' : 'No employees yet'}</p>
                  <p className="text-[12px] text-[#94A3B8]">{searchTerm ? 'Try a different name, email or role.' : 'Add your first employee to share the workload.'}</p>
                  {!searchTerm && canEdit && (
                    <button onClick={() => { setEditEmployee(null); setShowModal(true); }}
                      className="mt-2 h-9 px-4 rounded-full border border-[#00A86B] text-[#00A86B] text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#F0FDF4]">
                      <Plus className="w-4 h-4" /> Add Employee
                    </button>
                  )}
                </div>
              ) : (
                <>
                {/* Phones: one card per employee */}
                <ul className="md:hidden divide-y divide-[#F1F5F9]">
                  {filtered.map(emp => {
                    const granted = permittedCount(emp);
                    const pct = moduleCount ? Math.round((granted / moduleCount) * 100) : 0;
                    return (
                      <li key={emp._id} className="px-4 py-4">
                        <div className="flex items-start gap-3">
                          <span className={`w-10 h-10 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0 ${emp.isEmpActive ? 'bg-gradient-to-br from-[#00A86B] to-[#00875A] text-white' : 'bg-[#E2E8F0] text-[#64748B]'}`}>
                            {initials(emp.fullName)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-[14px] leading-snug text-[#0F172A] break-words">{emp.fullName}</div>
                                <div className="text-[12px] leading-snug text-[#64748B] break-all">{emp.email}</div>
                              </div>
                              <button
                                onClick={() => handleToggleStatus(emp)}
                                disabled={togglingId === emp._id || !canEdit || !canChange(emp)}
                                role="switch"
                                aria-checked={emp.isEmpActive}
                                aria-label={emp.isEmpActive ? 'Deactivate employee' : 'Activate employee'}
                                title={canEdit && !canChange(emp) ? whyLocked(emp) : undefined}
                                className="shrink-0 inline-flex items-center gap-1.5 disabled:opacity-60 pt-0.5"
                              >
                                <span className={`text-[11.5px] font-semibold ${emp.isEmpActive ? 'text-[#00A86B]' : 'text-[#94A3B8]'}`}>
                                  {togglingId === emp._id ? 'Updating…' : emp.isEmpActive ? 'Active' : 'Inactive'}
                                </span>
                                <span className={`relative w-9 h-5 rounded-full transition-colors ${emp.isEmpActive ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${emp.isEmpActive ? 'left-[18px]' : 'left-0.5'}`} />
                                </span>
                              </button>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-0.5 min-h-6 bg-[#F8FAFC] border border-[#EEF2F6] rounded-full text-[11.5px] font-medium text-[#334155] break-words">
                                <Briefcase className="w-3 h-3 text-[#94A3B8] shrink-0" />{emp.role}
                              </span>
                              {emp.team === 'sales' && <span className="px-1.5 py-px rounded-md bg-[#F0FDF4] text-[#00A86B] text-[10px] font-bold uppercase tracking-wider">Sales</span>}{isKamTeam(emp.team, emp.email) && <span className="px-1.5 py-px rounded-md bg-[#F1F5F9] text-[#334155] text-[10px] font-bold uppercase tracking-wider">KAM</span>}{isHrTeam(emp.team, emp.email) && <span className="px-1.5 py-px rounded-md bg-[#F0FDFA] text-[#0F766E] text-[10px] font-bold uppercase tracking-wider">HR</span>}{emp.supportRole === 'tech' && <span className="px-1.5 py-px rounded-md bg-violet-50 text-violet-700 text-[10px] font-bold uppercase tracking-wider">Tech</span>}
                              <span className="px-1.5 py-px rounded-md bg-[#F1F5F9] text-[#64748B] text-[10.5px] font-mono">ID {emp.employeeId}</span>
                              {emp.team === 'sales' && emp.referralCode && <span className="text-[11px] text-[#94A3B8]">Code <span className="font-mono font-semibold text-[#475569]">{emp.referralCode}</span></span>}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] px-3 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider">Permissions</div>
                            <div className="mt-1 flex items-center gap-2">
                              <span className="text-[12px] font-semibold text-[#0F172A] tabular-nums">{granted}/{moduleCount}</span>
                              <span className="flex-1 h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden"><span className="block h-full rounded-full bg-[#00A86B]" style={{ width: `${pct}%` }} /></span>
                            </div>
                          </div>
                          <div className="min-w-0 text-right">
                            <div className="text-[10.5px] font-semibold text-[#64748B] uppercase tracking-wider">Created</div>
                            <div className="mt-1 text-[12px] font-medium text-[#334155] whitespace-nowrap">{formatDate(emp.createdAt)}</div>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-2">
                          {isAdmin && !isEmployee && (
                            <button
                              disabled={!emp.isEmpActive || loginAsId === emp._id}
                              onClick={() => loginAs(emp)}
                              className="flex-1 h-9 rounded-full border border-[#E2E8F0] inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-[#475569] active:bg-[#F8FAFC] disabled:opacity-50 disabled:pointer-events-none"
                            >
                              <LogIn className="w-3.5 h-3.5" /> {loginAsId === emp._id ? 'Opening…' : 'Login'}
                            </button>
                          )}
                          {canEdit && canChange(emp) && (
                          <button
                            onClick={() => { setEditEmployee(emp); setShowModal(true); }}
                            className="flex-1 h-9 rounded-full border border-[#00A86B]/40 text-[#00A86B] inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold active:bg-[#F0FDF4]"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit
                          </button>
                          )}
                          {canDelete && canChange(emp) && (
                          <button
                            onClick={() => setDeleteTarget(emp)}
                            aria-label={`Delete ${emp.fullName}`}
                            className="w-9 h-9 shrink-0 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#94A3B8] active:bg-red-50 active:text-red-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          )}
                          {isEmployee && !canChange(emp) && (
                            <span className="flex-1 text-center text-[11.5px] text-[#94A3B8]" title={whyLocked(emp)}><Lock className="inline w-3 h-3 mr-1" />View only</span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <table className="hidden md:table w-full text-left border-collapse min-w-[900px]">
                  <thead>
                    <tr className="bg-[#E6F9F2] text-xs font-medium text-[#64748B] uppercase tracking-wider">
                      {([
                        ['No.', Hash], ['Employee', User], ['Role', Briefcase], ['Permissions', Shield], ['Status', Activity], ['Created', CalendarDays],
                      ] as [string, LucideIcon][]).map(([label, Icon]) => (
                        <th key={label} className="py-2.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5"><Icon className="w-3.5 h-3.5 shrink-0" /><span>{label}</span></div>
                        </th>
                      ))}
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5"><Settings2 className="w-3.5 h-3.5 shrink-0" /><span>Actions</span></div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-[12.5px] text-[#475569]">
                    {filtered.map((emp, i) => {
                      const granted = permittedCount(emp);
                      const pct = moduleCount ? Math.round((granted / moduleCount) * 100) : 0;
                      return (
                        <tr key={emp._id} className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FFFB] transition-colors">
                          <td className="py-3 px-4 text-[#94A3B8] font-medium tabular-nums">{i + 1}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <span className={`w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0 ${emp.isEmpActive ? 'bg-gradient-to-br from-[#00A86B] to-[#00875A] text-white' : 'bg-[#E2E8F0] text-[#64748B]'}`}>
                                {initials(emp.fullName)}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-[13px] text-[#0F172A] truncate">{emp.fullName}</div>
                                <div className="text-[11.5px] text-[#94A3B8] truncate">{emp.email}</div>
                                <span className="inline-block mt-1 px-1.5 py-px rounded-md bg-[#F1F5F9] text-[#64748B] text-[10.5px] font-mono">ID {emp.employeeId}</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1.5 px-2.5 h-7 bg-[#F8FAFC] border border-[#EEF2F6] rounded-full text-[12px] font-medium text-[#334155]">
                              <Briefcase className="w-3 h-3 text-[#94A3B8]" />{emp.role}
                              {emp.team === 'sales' && <span className="ml-1 px-1.5 py-px rounded-md bg-[#F0FDF4] text-[#00A86B] text-[10px] font-bold uppercase tracking-wider">Sales</span>}{isKamTeam(emp.team, emp.email) && <span className="ml-1 px-1.5 py-px rounded-md bg-[#F1F5F9] text-[#334155] text-[10px] font-bold uppercase tracking-wider">KAM</span>}{isHrTeam(emp.team, emp.email) && <span className="ml-1 px-1.5 py-px rounded-md bg-[#F0FDFA] text-[#0F766E] text-[10px] font-bold uppercase tracking-wider">HR</span>}{emp.supportRole === 'tech' && <span className="ml-1 px-1.5 py-px rounded-md bg-violet-50 text-violet-700 text-[10px] font-bold uppercase tracking-wider">Tech</span>}
                            </span>
                            {emp.team === 'sales' && emp.referralCode && <div className="text-[11px] text-[#94A3B8] mt-1 pl-1">Code <span className="font-mono font-semibold text-[#475569]">{emp.referralCode}</span></div>}
                          </td>
                          <td className="py-3 px-4">
                            <div className="w-[140px]">
                              <div className="flex items-center justify-between text-[11.5px]">
                                <span className="font-semibold text-[#0F172A] tabular-nums">{granted}/{moduleCount}</span>
                                <span className="text-[#94A3B8]">modules</span>
                              </div>
                              <div className="mt-1 h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                                <div className="h-full rounded-full bg-[#00A86B]" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <button
                              onClick={() => handleToggleStatus(emp)}
                              disabled={togglingId === emp._id || !canEdit || !canChange(emp)}
                              role="switch"
                              aria-checked={emp.isEmpActive}
                              className="inline-flex items-center gap-2 disabled:opacity-60"
                              title={!canEdit ? undefined : !canChange(emp) ? whyLocked(emp) : emp.isEmpActive ? 'Click to deactivate' : 'Click to activate'}
                            >
                              <span className={`relative w-9 h-5 rounded-full transition-colors ${emp.isEmpActive ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}>
                                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${emp.isEmpActive ? 'left-[18px]' : 'left-0.5'}`} />
                              </span>
                              <span className={`text-[12px] font-semibold ${emp.isEmpActive ? 'text-[#00A86B]' : 'text-[#94A3B8]'}`}>
                                {togglingId === emp._id ? 'Updating…' : emp.isEmpActive ? 'Active' : 'Inactive'}
                              </span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-[#64748B] whitespace-nowrap">{formatDate(emp.createdAt)}</td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {isAdmin && !isEmployee && (
                                <button
                                  disabled={!emp.isEmpActive || loginAsId === emp._id}
                                  onClick={() => loginAs(emp)}
                                  className="h-8 px-3 rounded-full border border-[#E2E8F0] inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#475569] hover:border-[#00A86B] hover:text-[#00A86B] disabled:opacity-50 disabled:pointer-events-none transition-colors"
                                  title={emp.isEmpActive ? 'Sign in as this employee' : 'Activate this employee first'}
                                >
                                  <LogIn className="w-3.5 h-3.5" /> {loginAsId === emp._id ? 'Opening…' : 'Login'}
                                </button>
                              )}
                              {canEdit && canChange(emp) && (
                              <button
                                onClick={() => { setEditEmployee(emp); setShowModal(true); }}
                                className="h-8 px-3 rounded-full border border-[#E2E8F0] inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#475569] hover:bg-[#F0FDF4] hover:text-[#00A86B] hover:border-[#00A86B]/40 transition-colors"
                                title="Edit"
                              >
                                <Edit2 className="w-3.5 h-3.5" /> Edit
                              </button>
                              )}
                              {canDelete && canChange(emp) && (
                              <button
                                onClick={() => setDeleteTarget(emp)}
                                aria-label={`Delete ${emp.fullName}`}
                                className="w-8 h-8 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#94A3B8] hover:bg-red-50 hover:text-red-500 hover:border-red-200 transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              )}
                              {isEmployee && !canChange(emp) && (
                                <span className="inline-flex items-center gap-1 text-[11.5px] text-[#94A3B8]" title={whyLocked(emp)}><Lock className="w-3 h-3" />View only</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <EmployeeModal
          employee={editEmployee}
          onClose={() => { setShowModal(false); setEditEmployee(null); }}
          onSaved={handleSaved}
          panel={panel}
        />
      )}

      {/* A new sales person's login details, ready to hand over */}
      {credentials && (() => {
        const loginUrl = `${window.location.origin}/employee-login`;
        const text = `Hi ${credentials.fullName}, your sales account is ready.\nLogin: ${loginUrl}\nEmail: ${credentials.email}\nPassword: ${credentials.password}${credentials.referralCode ? `\nYour referral code: ${credentials.referralCode}` : ''}\nPlease complete your KYC after signing in.`;
        return (
          <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-sm" onClick={() => setCredentials(null)} />
            <div className="relative w-full max-w-md bg-white rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.35)] p-6">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center"><UserCheck className="w-5 h-5" /></span>
                <div><h3 className="text-[15px] font-bold text-[#0F172A]">Sales account created</h3>
                  <p className="text-[12px] text-[#64748B]">{credentials.emailed ? `Login details were emailed to ${credentials.email}.` : 'Share these login details with the sales person.'}</p></div>
              </div>
              <pre className="mt-4 whitespace-pre-wrap break-all rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] p-3.5 text-[12.5px] text-[#0F172A] font-sans">{text}</pre>
              <div className="mt-4 flex gap-2">
                <button onClick={() => navigator.clipboard.writeText(text).then(() => showToast('success', 'Copied'))} className="flex-1 h-10 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] inline-flex items-center justify-center gap-1.5"><Copy className="w-4 h-4" />Copy</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="flex-1 h-10 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold inline-flex items-center justify-center">Share on WhatsApp</a>
              </div>
              <button onClick={() => setCredentials(null)} className="mt-2 w-full h-9 text-[12.5px] font-semibold text-[#64748B] hover:text-[#0F172A]">Done</button>
            </div>
          </div>
        );
      })()}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 z-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">Delete Employee</h3>
                <p className="text-xs text-[#64748B]">This action cannot be undone</p>
              </div>
            </div>
            <p className="text-xs text-[#475569] mb-5">
              Are you sure you want to delete <span className="font-bold">{deleteTarget.fullName}</span>? They will immediately lose access.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)}
                className="flex-1 h-10 rounded-full border border-[#E2E8F0] text-[#475569] text-[13px] font-semibold hover:bg-[#F8FAFC]">
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={!!deletingId}
                className="flex-1 h-10 rounded-full bg-red-500 text-white text-[13px] font-semibold hover:bg-red-600 disabled:opacity-50"
              >
                {deletingId ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
