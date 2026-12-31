import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminLayout } from '../../../components/admin/layout/AdminLayout';
import { TableLoader } from '../../../components/ui/TableLoader';
import { Toast } from '../../../components/ui/Toast';
import { useToast } from '../../../hooks/useToast';
import { ColorField } from '../../../components/admin/companies/ColorField';
import { ImageDimensionUpload } from '../../../components/admin/companies/ImageDimensionUpload';
import { ClassicLabelPreview, ModernLabelPreview, type LabelTemplate } from '../../../components/admin/companies/LabelTemplatePreviews';
import {
  companiesApi, type CompanySummary, type ConfigGroups, type ConfigFieldHint, type GroupStatusMap, type WebhookAddress,
} from '../../../services/companiesApi';
import {
  Plus, ArrowLeft, Building2, Globe, CheckCircle2, Clock, Pencil, X, ChevronRight, Copy, ExternalLink,
  Activity, ListChecks, CalendarDays, KeyRound, Database, Palette, ShieldCheck, Truck, CreditCard, Bell,
  HardDrive, Webhook, BadgeCheck, IdCard, Tag, CalendarClock, Receipt, Settings2, Search, Layers, AlertCircle, Check, type LucideIcon,
} from 'lucide-react';

type View = 'list' | 'create' | 'detail';

// A logo is a wide wordmark/banner in practice (ShipexFrontend's own current
// logo is ~2.6:1), never a forced square — the shape check below is a range,
// not one exact size, so an admin can upload a company's real logo as-is
// instead of having to pre-distort it into a square first. A favicon really
// is square, so that one stays tight.
const LOGO_SHAPE = { minWidth: 120, minHeight: 40, aspectRatio: { min: 1, max: 4 }, hint: 'roughly a wide logo, min 120×40px' };
const FAVICON_SHAPE = { minWidth: 32, minHeight: 32, aspectRatio: { min: 0.9, max: 1.1 }, hint: 'square, min 32×32px' };
// Shown in an empty table/list instead of the platform's default illustration — roughly
// square like that default, but with enough tolerance for most simple illustrations.
const EMPTY_STATE_SHAPE = { minWidth: 150, minHeight: 150, aspectRatio: { min: 0.7, max: 1.4 }, hint: 'roughly square, min 150×150px' };

const STATUS_BADGE: Record<string, string> = {
  onboarding: 'bg-amber-50 text-amber-700 border-amber-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  suspended: 'bg-red-50 text-red-700 border-red-200',
  disabled: 'bg-slate-50 text-slate-700 border-slate-200',
};

const STATUS_DOT: Record<string, string> = {
  onboarding: 'bg-amber-500', active: 'bg-emerald-500', suspended: 'bg-red-500', disabled: 'bg-slate-400',
};
const softCard = 'bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)]';
const sectionId = (title: string) => 'sec-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`${STATUS_BADGE[status] || STATUS_BADGE.disabled} inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10.5px] font-semibold capitalize`}>
      <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[status] || STATUS_DOT.disabled}`} />{status}
    </span>
  );
}

function CompanyAvatar({ name, logoUrl, size = 'md' }: { name: string; logoUrl?: string; size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'w-14 h-14 rounded-2xl text-[20px]' : 'w-9 h-9 rounded-xl text-[13px]';
  // a company's logo is shown exactly as that company supplied it, on white, in light and dark mode alike
  if (logoUrl) return <span data-keep-light className="contents"><img src={logoUrl} alt="" className={`${box} object-contain bg-white border border-[#E2E8F0] p-1 shrink-0`} /></span>;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  return <div className={`${box} bg-gradient-to-br from-[#00A86B] to-[#00875A] text-white font-bold flex items-center justify-center shrink-0`}>{initials}</div>;
}

function slugify(input: string) {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function AdminCompanies() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view = (searchParams.get('view') as View) || 'list';
  const activeKey = searchParams.get('key') || '';

  const goTo = (v: View, key?: string) => {
    const params: Record<string, string> = {};
    if (v !== 'list') params.view = v;
    if (key) params.key = key;
    setSearchParams(params);
  };

  return (
    <AdminLayout>
      {view === 'list' && <CompaniesList onCreate={() => goTo('create')} onOpen={key => goTo('detail', key)} />}
      {view === 'create' && <CompanyCreateForm onBack={() => goTo('list')} onCreated={key => goTo('detail', key)} />}
      {view === 'detail' && activeKey && <CompanyDetail tenantKey={activeKey} onBack={() => goTo('list')} />}
    </AdminLayout>
  );
}

// ─── List view ──────────────────────────────────────────────────────────────
function CompaniesList({ onCreate, onOpen }: { onCreate: () => void; onOpen: (key: string) => void }) {
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | CompanySummary['status']>('all');

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await companiesApi.list();
      setCompanies(res.data.companies || []);
    } catch {
      setError('Failed to load companies. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCompanies(); }, [fetchCompanies]);

  const count = (st: CompanySummary['status']) => companies.filter(c => c.status === st).length;
  const stats: { label: string; value: number; icon: LucideIcon; tone: string }[] = [
    { label: 'Total Companies', value: companies.length, icon: Layers, tone: 'bg-[#F1F5F9] text-[#475569]' },
    { label: 'Active', value: count('active'), icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-600' },
    { label: 'Onboarding', value: count('onboarding'), icon: Clock, tone: 'bg-amber-50 text-amber-600' },
    { label: 'Setup Pending', value: companies.filter(c => !c.requiredSetupComplete).length, icon: AlertCircle, tone: 'bg-red-50 text-red-500' },
  ];
  const tabs: { key: 'all' | CompanySummary['status']; label: string }[] = [
    { key: 'all', label: 'All' }, { key: 'active', label: 'Active' }, { key: 'onboarding', label: 'Onboarding' },
    { key: 'suspended', label: 'Suspended' }, { key: 'disabled', label: 'Disabled' },
  ];
  const q = query.trim().toLowerCase();
  const visible = companies.filter(c =>
    (tab === 'all' || c.status === tab) &&
    (!q || c.displayName.toLowerCase().includes(q) || c.tenantKey.toLowerCase().includes(q) || c.domains.some(d => d.hostname.toLowerCase().includes(q))));

  return (
    <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-[#F8FAFC] overflow-y-auto">
      <div className="px-4 md:px-6 pt-5 pb-6 flex flex-col gap-5">
        {/* Title */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center shrink-0"><Building2 className="w-5 h-5" /></span>
            <div className="min-w-0">
              <h1 className="text-[18px] font-bold text-[#0F172A]">Companies</h1>
              <p className="text-[12.5px] text-[#64748B] truncate">White-label companies onboarded onto the shared platform</p>
            </div>
          </div>
          <button
            onClick={onCreate}
            className="flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold shadow-sm transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" /> Add Company
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          {stats.map(st => (
            <div key={st.label} className={`${softCard} px-4 py-3.5 flex items-center justify-between gap-3`}>
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-[#64748B] truncate">{st.label}</div>
                <div className="text-[22px] font-bold text-[#0F172A] tabular-nums leading-tight mt-0.5">{loading ? '—' : st.value}</div>
              </div>
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${st.tone}`}><st.icon className="w-5 h-5" /></span>
            </div>
          ))}
        </div>

        {/* Table card */}
        <div className={`${softCard} overflow-hidden`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3 border-b border-[#F1F5F9]">
            <div className="flex items-center gap-1 overflow-x-auto">
              {tabs.map(t => {
                const n = t.key === 'all' ? companies.length : count(t.key);
                const active = tab === t.key;
                return (
                  <button key={t.key} type="button" onClick={() => setTab(t.key)}
                    className={`h-8 px-3 rounded-full text-[12.5px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${active ? 'bg-[#F0FDF4] text-[#00A86B]' : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'}`}>
                    {t.label}
                    <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] flex items-center justify-center ${active ? 'bg-[#00A86B] text-white' : 'bg-[#F1F5F9] text-[#64748B]'}`}>{n}</span>
                  </button>
                );
              })}
            </div>
            <div className="relative md:w-[280px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8] pointer-events-none" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, key or domain"
                className="w-full h-9 pl-10 pr-4 rounded-full border border-[#E2E8F0] bg-white text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00A86B] focus:ring-1 focus:ring-[#00A86B] transition-colors" />
            </div>
          </div>

          <div className="relative overflow-x-auto min-h-[220px]">
            {loading && <TableLoader />}
            {error ? (
              <p className="p-6 text-[12px] text-red-500">{error}</p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#E6F9F2]">
                  <tr className="text-xs font-medium text-[#64748B] uppercase tracking-wider">
                    {([
                      ['Company', Building2], ['Domain', Globe], ['Status', Activity], ['Setup', ListChecks], ['Created', CalendarDays],
                    ] as [string, LucideIcon][]).map(([label, Icon]) => (
                      <th key={label} className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5"><Icon className="w-3.5 h-3.5 shrink-0" /><span>{label}</span></div>
                      </th>
                    ))}
                    <th className="py-2.5 px-4 text-right">&nbsp;</th>
                  </tr>
                </thead>
                <tbody className="text-[12.5px] text-[#475569]">
                  {visible.length === 0 && !loading ? (
                    <tr><td colSpan={6} className="py-14 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <span className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center"><Building2 className="w-6 h-6 text-[#94A3B8]" /></span>
                        <p className="text-[13px] font-semibold text-[#0F172A]">{companies.length === 0 ? 'No companies onboarded yet' : 'No companies match'}</p>
                        <p className="text-[12px] text-[#94A3B8]">{companies.length === 0 ? 'Add your first white-label company to get started.' : 'Try a different search or status.'}</p>
                      </div>
                    </td></tr>
                  ) : visible.map(c => {
                    const primaryDomain = c.domains.find(d => d.isPrimary)?.hostname || c.domains[0]?.hostname || '—';
                    return (
                      <tr
                        key={c.tenantKey}
                        onClick={() => onOpen(c.tenantKey)}
                        className="group border-b border-[#F1F5F9] last:border-b-0 cursor-pointer hover:bg-[#F8FFFB] transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <CompanyAvatar name={c.displayName} logoUrl={c.branding?.logoUrl} />
                            <div className="min-w-0">
                              <p className="font-semibold text-[13px] text-[#0F172A] group-hover:text-[#00A86B] transition-colors flex items-center gap-1.5">
                                {c.displayName}
                                {c.isDefaultTenant && <span className="px-1.5 py-px rounded-md bg-[#F1F5F9] text-[#64748B] text-[9.5px] font-bold uppercase tracking-wider">Default</span>}
                              </p>
                              <p className="text-[11px] text-[#94A3B8] font-mono">{c.tenantKey}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-[#F8FAFC] border border-[#EEF2F6] text-[#334155]">
                            <Globe className="w-3 h-3 text-[#94A3B8]" />{primaryDomain}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <StatusPill status={c.status} />
                            {c.jobsEnabled && <span className="px-2 py-0.5 rounded-full border border-sky-200 bg-sky-50 text-sky-700 text-[10.5px] font-semibold">Jobs on</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {c.requiredSetupComplete ? (
                            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#00A86B]"><CheckCircle2 className="w-3.5 h-3.5" /> Complete</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-amber-600"><Clock className="w-3.5 h-3.5" /> Incomplete</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#64748B] whitespace-nowrap">{new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                        <td className="py-3 px-4 text-right">
                          <span className="inline-flex items-center gap-1 h-8 px-3 rounded-full text-[12px] font-semibold text-[#64748B] group-hover:text-[#00A86B] group-hover:bg-[#F0FDF4] transition-colors">
                            Manage <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Create view (stage 1 — required fields only) ──────────────────────────
function CompanyCreateForm({ onBack, onCreated }: { onBack: () => void; onCreated: (key: string) => void }) {
  const { toast, showToast } = useToast();
  const [displayName, setDisplayName] = useState('');
  const [tenantKey, setTenantKey] = useState('');
  const [keyEdited, setKeyEdited] = useState(false);
  const [domain, setDomain] = useState('');
  const [mongoUri, setMongoUri] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#00A86B');
  const [secondaryColor, setSecondaryColor] = useState('');
  const [autoVerifyEmail, setAutoVerifyEmail] = useState(false);
  const [autoVerifyPhone, setAutoVerifyPhone] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [faviconFile, setFaviconFile] = useState<File | null>(null);
  const [faviconPreview, setFaviconPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!keyEdited) setTenantKey(slugify(displayName));
  }, [displayName, keyEdited]);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!displayName.trim()) e.displayName = 'Required';
    if (!slugify(tenantKey)) e.tenantKey = 'Required';
    if (!domain.trim()) e.domain = 'Required';
    if (!mongoUri.trim()) e.mongoUri = 'Required';
    if (!logoFile) e.logo = 'Required';
    if (!/^#[0-9a-fA-F]{6}$/.test(primaryColor)) e.primaryColor = 'Enter a valid hex color';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);
    try {
      const logoUpload = await companiesApi.uploadPendingAsset(logoFile as File);
      const logoUrl = logoUpload.data.url;

      let faviconUrl: string | undefined;
      if (faviconFile) {
        const faviconUpload = await companiesApi.uploadPendingAsset(faviconFile);
        faviconUrl = faviconUpload.data.url;
      }

      const res = await companiesApi.create({
        displayName: displayName.trim(),
        tenantKey: slugify(tenantKey),
        domain: domain.trim(),
        mongoUri: mongoUri.trim(),
        logoUrl,
        faviconUrl,
        primaryColor,
        secondaryColor: secondaryColor || undefined,
        autoVerifyEmail,
        autoVerifyPhone,
      });

      showToast('success', 'Company created — you can fill in the rest of its setup now.');
      setTimeout(() => onCreated(res.data.company.tenantKey), 600);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to create company');
    } finally {
      setSubmitting(false);
    }
  };

  const labelCls = 'block text-[12px] font-semibold text-[#475569] mb-1.5';
  const hintCls = 'font-normal text-[#94A3B8]';
  const inputCls = (hasError?: boolean) =>
    `w-full h-10 pl-10 pr-4 bg-white border rounded-full text-[13px] font-medium text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none focus:ring-1 transition-colors ${hasError ? 'border-red-300 focus:border-red-400 focus:ring-red-200' : 'border-[#E2E8F0] focus:border-[#00A86B] focus:ring-[#00A86B]'}`;
  const iconCls = 'absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8] pointer-events-none';
  const errCls = 'text-[11.5px] text-red-500 mt-1.5 pl-1';
  const cardCls = 'bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)]';

  const FormSection = ({ icon: Icon, title, subtitle, children }: { icon: LucideIcon; title: string; subtitle: string; children: React.ReactNode }) => (
    <section className={cardCls}>
      <div className="flex items-start gap-3 px-5 py-4 border-b border-[#F1F5F9]">
        <span className="w-9 h-9 rounded-xl bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center shrink-0"><Icon className="w-[18px] h-[18px]" /></span>
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[#0F172A]">{title}</h2>
          <p className="text-[12px] text-[#64748B] mt-0.5">{subtitle}</p>
        </div>
      </div>
      <div className="p-5 flex flex-col gap-4">{children}</div>
    </section>
  );

  return (
    <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-[#F8FAFC]">
      <Toast toast={toast} onClose={() => {}} />
      <div className="flex items-center gap-3 px-4 md:px-6 py-4 bg-white border-b border-[#E2E8F0] shrink-0">
        <button onClick={onBack} aria-label="Back to companies" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors"><ArrowLeft className="w-4 h-4" /></button>
        <div className="min-w-0">
          <h1 className="text-[16px] font-semibold text-[#0F172A]">Add Company</h1>
          <p className="text-[12px] text-[#64748B] truncate">Only what's needed to stand this company up. Everything else can be filled in afterwards, one field at a time.</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-6xl w-full mx-auto px-4 md:px-6 py-6 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          {/* Identity */}
          {FormSection({
            icon: Building2, title: 'Company identity', subtitle: 'How this company is named and where its app lives.',
            children: (
              <>
                <div>
                  <label className={labelCls}>Company Name <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Building2 className={iconCls} />
                    <input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Acme Logistics" name="company-display-name" autoComplete="off" className={inputCls(!!errors.displayName)} />
                  </div>
                  {errors.displayName && <p className={errCls}>{errors.displayName}</p>}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Company Key <span className="text-red-500">*</span> <span className={hintCls}>· can't be changed later</span></label>
                    <div className="relative">
                      <KeyRound className={iconCls} />
                      <input
                        value={tenantKey}
                        onChange={e => { setTenantKey(e.target.value); setKeyEdited(true); }}
                        placeholder="acme-logistics"
                        name="company-tenant-key"
                        autoComplete="off"
                        className={`${inputCls(!!errors.tenantKey)} font-mono`}
                      />
                    </div>
                    {errors.tenantKey ? <p className={errCls}>{errors.tenantKey}</p> : <p className="text-[11.5px] text-[#94A3B8] mt-1.5 pl-1">Used internally. Auto-filled from the name.</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Domain <span className="text-red-500">*</span></label>
                    <div className="relative">
                      <Globe className={iconCls} />
                      <input value={domain} onChange={e => setDomain(e.target.value)} placeholder="app.acmelogistics.com" name="company-domain" autoComplete="off" className={inputCls(!!errors.domain)} />
                    </div>
                    {errors.domain ? <p className={errCls}>{errors.domain}</p> : <p className="text-[11.5px] text-[#94A3B8] mt-1.5 pl-1">Where this company's app will be reachable.</p>}
                  </div>
                </div>
              </>
            ),
          })}

          {/* Database */}
          {FormSection({
            icon: Database, title: 'Database', subtitle: "This company's own, isolated database.",
            children: (
              <div>
                <label className={labelCls}>MongoDB Connection URI <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Database className={iconCls} />
                  <input
                    value={mongoUri}
                    onChange={e => setMongoUri(e.target.value)}
                    placeholder="mongodb+srv://user:pass@cluster.mongodb.net/dbname"
                    type="password"
                    name="company-mongo-uri"
                    autoComplete="new-password"
                    className={inputCls(!!errors.mongoUri)}
                  />
                </div>
                {errors.mongoUri ? <p className={errCls}>{errors.mongoUri}</p> : <p className="text-[11.5px] text-[#94A3B8] mt-1.5 pl-1">We'll check this is reachable before creating the company.</p>}
              </div>
            ),
          })}

          {/* Branding */}
          {FormSection({
            icon: Palette, title: 'Branding', subtitle: 'Logo, favicon and brand colours shown across the company app.',
            children: (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ImageDimensionUpload
                    label="Logo"
                    {...LOGO_SHAPE}
                    value={logoPreview}
                    required
                    onFileValidated={(file, preview) => { setLogoFile(file); setLogoPreview(preview); }}
                    onClear={() => { setLogoFile(null); setLogoPreview(null); }}
                  />
                  <ImageDimensionUpload
                    label="Favicon"
                    {...FAVICON_SHAPE}
                    value={faviconPreview}
                    onFileValidated={(file, preview) => { setFaviconFile(file); setFaviconPreview(preview); }}
                    onClear={() => { setFaviconFile(null); setFaviconPreview(null); }}
                  />
                </div>
                {errors.logo && <p className={errCls}>{errors.logo}</p>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ColorField label="Primary Color" value={primaryColor} onChange={setPrimaryColor} required />
                  <ColorField label="Secondary Color" value={secondaryColor} onChange={setSecondaryColor} />
                </div>
                {errors.primaryColor && <p className={errCls}>{errors.primaryColor}</p>}
              </>
            ),
          })}

          {/* Verification */}
          {FormSection({
            icon: ShieldCheck, title: 'Sign-up verification', subtitle: 'Choose whether new users must verify their email and phone.',
            children: (
              <div className="flex flex-col gap-3">
                <VerificationSwitch label="Email verification" autoVerified={autoVerifyEmail} onToggle={() => setAutoVerifyEmail((v) => !v)} />
                <VerificationSwitch label="Phone verification" autoVerified={autoVerifyPhone} onToggle={() => setAutoVerifyPhone((v) => !v)} />
              </div>
            ),
          })}
        </div>

        {/* Live preview + checklist */}
        <aside className="lg:sticky lg:top-6 flex flex-col gap-4">
          <div className={`${cardCls} overflow-hidden`}>
            <div className="px-4 py-3 border-b border-[#F1F5F9] text-[12px] font-semibold text-[#64748B] uppercase tracking-wider">Brand preview</div>
            <div className="p-4">
              {/* how the company's own site will look: always the light design, whatever theme the console is in */}
              <div data-keep-light className="rounded-xl border border-[#E2E8F0] overflow-hidden">
                <div className="h-11 px-3 flex items-center gap-2 bg-white border-b border-[#F1F5F9]">
                  {logoPreview
                    ? <img src={logoPreview} alt="" className="h-6 max-w-[110px] object-contain" />
                    : <span className="text-[13px] font-bold truncate" style={{ color: primaryColor }}>{displayName || 'Your company'}</span>}
                  <span className="ml-auto w-16 h-5 rounded-full" style={{ backgroundColor: primaryColor }} />
                </div>
                <div className="p-3 bg-[#F8FAFC] space-y-2">
                  <div className="h-2 w-3/4 rounded-full bg-[#E2E8F0]" />
                  <div className="h-2 w-1/2 rounded-full bg-[#E2E8F0]" />
                  <div className="flex gap-2 pt-1">
                    <span className="h-7 px-3 rounded-full text-white text-[11px] font-semibold flex items-center" style={{ backgroundColor: primaryColor }}>Primary</span>
                    <span className="h-7 px-3 rounded-full text-[11px] font-semibold flex items-center border" style={{ borderColor: secondaryColor || '#CBD5E1', color: secondaryColor || '#64748B' }}>Secondary</span>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[12px] text-[#64748B] truncate">
                <Globe className="w-3.5 h-3.5 inline -mt-0.5 mr-1 text-[#94A3B8]" />{domain || 'app.yourcompany.com'}
              </p>
            </div>
          </div>

          <div className={`${cardCls} p-4`}>
            <div className="text-[12px] font-semibold text-[#64748B] uppercase tracking-wider mb-3">Required to create</div>
            <ul className="space-y-2.5">
              {[
                ['Company name', !!displayName.trim()],
                ['Company key', !!slugify(tenantKey)],
                ['Domain', !!domain.trim()],
                ['MongoDB URI', !!mongoUri.trim()],
                ['Logo', !!logoFile],
                ['Primary colour', /^#[0-9a-fA-F]{6}$/.test(primaryColor)],
              ].map(([label, done]) => (
                <li key={label as string} className="flex items-center gap-2.5 text-[12.5px]">
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${done ? 'bg-[#00A86B] text-white' : 'border border-[#CBD5E1] text-transparent'}`}><Check className="w-3 h-3" strokeWidth={3} /></span>
                  <span className={done ? 'text-[#0F172A] font-medium' : 'text-[#64748B]'}>{label as string}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
        </div>
      </div>

      {/* Sticky actions */}
      <div className="shrink-0 bg-white border-t border-[#E2E8F0] py-3">
        <div className="max-w-6xl mx-auto px-4 md:px-6 flex items-center justify-between gap-3">
          <p className="hidden sm:block text-[12px] text-[#94A3B8]"><span className="text-red-500">*</span> Required fields</p>
          <div className="flex gap-3 ml-auto">
            <button onClick={onBack} className="h-10 px-5 rounded-full border border-[#E2E8F0] text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors">Cancel</button>
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="h-10 px-6 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[13px] font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? 'Creating…' : 'Create Company'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Detail view (stage 2 — fill in the rest, one group at a time) ─────────
const GROUP_LABELS: Record<string, string> = {
  delhivery: 'Delhivery', dtdc: 'DTDC', ekart: 'Ekart', shadowfax: 'Shadowfax',
  smartship: 'SmartShip', zipypost: 'Zipypost', amazon: 'Amazon', boxdLogistics: 'BoxdLogistics', proship: 'Proship',
  shiprocket: 'Shiprocket', shreeMaruti: 'Shree Maruti',
  razorpay: 'Razorpay', cashfree: 'Cashfree (KYC verification)', cashfreePg: 'Cashfree Payment Gateway (recharges)',
  smtp: 'Email (SMTP)', whatsapp: 'WhatsApp', sms: 'SMS', aiCalling: 'AI Calling (EchQ)', s3: 'File Storage (S3)', core: 'Core / Security',
};

// Generic field hints per category so the edit modal shows sensible labels
// without the backend needing to know about them — it stores whatever JSON
// is submitted, so adding a new provider later is a frontend-only change.
const GROUP_FIELD_HINTS: Record<string, { key: string; label: string; secret?: boolean }[]> = {
  couriers: [
    { key: 'apiKey', label: 'API Key', secret: true },
    { key: 'apiSecret', label: 'API Secret', secret: true },
    { key: 'accountId', label: 'Account / Client ID' },
  ],
  payments: [
    { key: 'keyId', label: 'Key ID' },
    { key: 'keySecret', label: 'Key Secret', secret: true },
    { key: 'webhookSecret', label: 'Webhook Secret', secret: true },
  ],
  smtp: [
    { key: 'host', label: 'SMTP Host' },
    { key: 'port', label: 'Port' },
    { key: 'username', label: 'Username' },
    { key: 'password', label: 'Password', secret: true },
  ],
  whatsapp: [
    { key: 'apiKey', label: 'API Key', secret: true },
    { key: 'phoneNumberId', label: 'Phone Number ID' },
  ],
  sms: [
    { key: 'apiKey', label: 'API Key', secret: true },
    { key: 'senderId', label: 'Sender ID' },
  ],
  s3: [
    { key: 'accessKeyId', label: 'Access Key ID' },
    { key: 'secretAccessKey', label: 'Secret Access Key', secret: true },
    { key: 'bucket', label: 'Bucket' },
    { key: 'region', label: 'Region' },
  ],
  core: [
    { key: 'jwtSecret', label: 'JWT Secret', secret: true },
    { key: 'sessionSecret', label: 'Session Secret', secret: true },
    { key: 'cronToken', label: 'Cron Trigger Token (lets a scheduler run this company\'s COD jobs)', secret: true },
  ],
};

function fieldHintsFor(category: string, key: string) {
  if (category === 'core') return GROUP_FIELD_HINTS.core;
  return GROUP_FIELD_HINTS[key] || GROUP_FIELD_HINTS[category] || [{ key: 'value', label: 'Value', secret: true }];
}

function CompanyDetail({ tenantKey, onBack }: { tenantKey: string; onBack: () => void }) {
  const { toast, showToast } = useToast();
  const [company, setCompany] = useState<CompanySummary | null>(null);
  const [groupStatus, setGroupStatus] = useState<GroupStatusMap>({});
  const [groups, setGroups] = useState<ConfigGroups | null>(null);
  // the exact fields the backend expects per group (courier groups today); empty against an older backend
  const [fieldCatalog, setFieldCatalog] = useState<Record<string, ConfigFieldHint[]>>({});
  const [courierLabels, setCourierLabels] = useState<Record<string, string>>({});
  // couriers a company gets only when switched on here (ShipexIndia B2B): off while the company has no courier list
  const [optInCouriers, setOptInCouriers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingGroup, setEditingGroup] = useState<{ category: string; key: string; groupKey: string } | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [detailRes, groupsRes] = await Promise.all([companiesApi.getOne(tenantKey), companiesApi.configGroups()]);
      setCompany(detailRes.data.company);
      setGroupStatus(detailRes.data.groupStatus);
      setGroups(groupsRes.data.groups);
      setFieldCatalog(groupsRes.data.fields || {});
      setCourierLabels(groupsRes.data.courierLabels || {});
      setOptInCouriers(groupsRes.data.optInCouriers || []);
    } catch {
      showToast('error', 'Failed to load company');
    } finally {
      setLoading(false);
    }
  }, [tenantKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  // The full-page loader is for the first load and for switching company only. A reload after a save keeps the
  // page mounted (showing the previous data until the fresh data lands), so the scroll position is not lost.
  if (!company || !groups || (loading && company.tenantKey !== tenantKey)) {
    return (
      <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-white relative">
        <TableLoader />
      </div>
    );
  }

  const groupSections: { category: string; label: string; keys: string[] }[] = [
    { category: 'core', label: 'Core / Security', keys: ['core'] },
    { category: 'couriers', label: 'Courier Credentials', keys: groups.couriers },
    { category: 'payments', label: 'Payment Gateways', keys: groups.payments },
    { category: 'notifications', label: 'Notifications', keys: groups.notifications },
    { category: 'storage', label: 'File Storage', keys: groups.storage },
  ];

  const primaryDomain = company.domains.find(d => d.isPrimary)?.hostname || company.domains[0]?.hostname || '';

  return (
    <div className="flex flex-col h-[calc(100vh-72px)] -m-4 md:-m-6 bg-[#F8FAFC]">
      <Toast toast={toast} onClose={() => {}} />
      {editingDetails && (
        <CompanyDetailsModal company={company} onClose={() => setEditingDetails(false)} onSaved={load} showToast={showToast} />
      )}

      <div className="flex-1 overflow-y-auto" id="company-detail-scroll">
        <div className="max-w-6xl w-full mx-auto px-4 md:px-6 py-5 flex flex-col gap-5">
          {/* Hero */}
          <div className={`${softCard} p-5`}>
            <div className="flex items-start gap-4">
              <button onClick={onBack} aria-label="Back to companies" className="w-9 h-9 rounded-full border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors shrink-0"><ArrowLeft className="w-4 h-4" /></button>
              <CompanyAvatar name={company.displayName} logoUrl={company.branding?.logoUrl} size="lg" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-[20px] font-bold text-[#0F172A] truncate">{company.displayName}</h1>
                  <StatusPill status={company.status} />
                  {company.isDefaultTenant && <span className="px-2 py-0.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] text-[10.5px] font-semibold">Default</span>}
                  <button onClick={() => setEditingDetails(true)} aria-label="Edit company details" className="p-1.5 rounded-full text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#F0FDF4] transition-colors">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-2 flex-wrap text-[12.5px] text-[#64748B]">
                  <span className="font-mono px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#475569] text-[11.5px]">{company.tenantKey}</span>
                  {primaryDomain && (
                    <a href={`https://${primaryDomain}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-[#00A86B] hover:underline">
                      <Globe className="w-3.5 h-3.5" />{primaryDomain}
                    </a>
                  )}
                </div>
              </div>
              {primaryDomain && (
                <a
                  href={`https://${primaryDomain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${primaryDomain} in a new tab`}
                  className="hidden sm:flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12.5px] font-semibold shadow-sm transition-colors shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Visit site
                </a>
              )}
            </div>
            <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Setup', value: company.requiredSetupComplete ? 'Complete' : 'Incomplete', tone: company.requiredSetupComplete ? 'text-[#00A86B]' : 'text-amber-600', icon: ListChecks },
                { label: 'Domains', value: String(company.domains.length), tone: 'text-[#0F172A]', icon: Globe },
                { label: 'Couriers enabled', value: company.enabledCouriers ? String(company.enabledCouriers.length) : 'All', tone: 'text-[#0F172A]', icon: Truck },
                { label: 'Created', value: new Date(company.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), tone: 'text-[#0F172A]', icon: CalendarDays },
              ].map(f => (
                <div key={f.label} className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] px-3.5 py-2.5 flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#EEF2F6] flex items-center justify-center shrink-0"><f.icon className="w-4 h-4 text-[#64748B]" /></span>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#64748B]">{f.label}</div>
                    <div className={`text-[13px] font-semibold truncate ${f.tone}`}>{f.value}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5 items-start">
          {/* Section nav */}
          <nav className="hidden lg:block sticky top-5 bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-2">
            {['Status', 'Branding', 'Invoice Billing & Tax Details', 'Domains', ...groupSections.map(g => g.label), 'Webhook addresses', 'Email & phone verification', 'KYC methods', 'Two-factor authentication', 'Label design', 'Scheduled jobs'].map(title => {
              const Icon = SECTION_ICONS[title] || Settings2;
              return (
                <button key={title} type="button"
                  onClick={() => document.getElementById(sectionId(title))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[12.5px] font-medium text-[#475569] hover:bg-[#F0FDF4] hover:text-[#00A86B] transition-colors">
                  <Icon className="w-4 h-4 shrink-0" /><span className="truncate">{title}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex flex-col gap-5 min-w-0">
          <StatusSection company={company} onSaved={load} showToast={showToast} />
          <BrandingSection company={company} onSaved={load} showToast={showToast} />
          <BillingDetailsSection company={company} onSaved={load} showToast={showToast} />
          <DomainsSection company={company} onSaved={load} showToast={showToast} />

          {groupSections.map(section => (
            <SectionCard key={section.category} title={section.label}>
              {section.category === 'couriers' ? (
                <CourierMultiSelect
                  tenantKey={tenantKey}
                  allCourierKeys={groups.couriers}
                  courierLabels={courierLabels}
                  optInCouriers={optInCouriers}
                  enabledCouriers={company.enabledCouriers}
                  onSaved={load}
                />
              ) : (
                <div className="flex flex-col divide-y divide-[#F1F5F9]">
                  {section.keys.map(key => {
                    const groupKey = section.category === 'core' ? 'core' : `${section.category}.${key}`;
                    const status = groupStatus[groupKey];
                    const isSet = section.category === 'core'
                      ? (status as any)?.jwtSecret === 'set'
                      : status === 'set';
                    return (
                      <div key={key} className="flex items-center justify-between py-3">
                        <span className="text-[13px] font-medium text-[#334155]">{GROUP_LABELS[key] || key}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${isSet ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                            {isSet ? 'Configured' : 'Not configured'}
                          </span>
                          <button
                            onClick={() => setEditingGroup({ category: section.category, key, groupKey })}
                            className="p-1.5 rounded-[6px] text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {section.category === 'payments' && (
                <PaymentGatewaySwitch company={company} groupStatus={groupStatus} onSaved={load} showToast={showToast} />
              )}
            </SectionCard>
          ))}

          <WebhookAddressesSection tenantKey={tenantKey} refreshKey={JSON.stringify(groupStatus)} />

          <ContactVerificationSection company={company} onSaved={load} showToast={showToast} />
          <KycMethodsSection company={company} onSaved={load} showToast={showToast} />
          <TwoFactorSection company={company} onSaved={load} showToast={showToast} />
          <LabelTemplateSection company={company} onSaved={load} showToast={showToast} />
          <JobsSection company={company} onSaved={load} showToast={showToast} />
          </div>
          </div>
        </div>
      </div>

      {editingGroup && (
        <GroupEditModal
          tenantKey={tenantKey}
          category={editingGroup.category}
          keyName={editingGroup.key}
          serverFields={fieldCatalog[editingGroup.groupKey]}
          groupKey={editingGroup.groupKey}
          onClose={() => setEditingGroup(null)}
          onSaved={() => { setEditingGroup(null); load(); showToast('success', 'Saved'); }}
        />
      )}
    </div>
  );
}

function WebhookAddressesSection({ tenantKey, refreshKey }: { tenantKey: string; refreshKey: string }) {
  const [urls, setUrls] = useState<WebhookAddress[] | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  // Which row's inline "Set secret" editor is open, keyed by url — nothing to do with the removed
  // per-courier credential editor; this sets exactly one field (secretField) in that courier's/gateway's
  // group, merged with whatever else is already saved there (PATCH .../config/:groupKey merges, never
  // overwrites the whole group).
  const [settingSecretFor, setSettingSecretFor] = useState<string | null>(null);
  const [secretDraft, setSecretDraft] = useState('');
  const [secretSaving, setSecretSaving] = useState(false);
  const [secretError, setSecretError] = useState('');
  // Revealed secret values, keyed by url; only fetched when "Show" is clicked
  const [shownSecret, setShownSecret] = useState<Record<string, string>>({});
  const [showError, setShowError] = useState<Record<string, string>>({});

  const reload = useCallback(() => {
    return companiesApi.webhookUrls(tenantKey)
      .then(res => { setUrls(res.data.urls); setError(''); })
      .catch(() => { setError('Could not load the webhook addresses'); });
  }, [tenantKey]);

  // reload when a settings group is saved: the "secret set" badges come from the same settings
  useEffect(() => {
    let cancelled = false;
    companiesApi.webhookUrls(tenantKey)
      .then(res => { if (!cancelled) { setUrls(res.data.urls); setError(''); } })
      .catch(() => { if (!cancelled) setError('Could not load the webhook addresses'); });
    return () => { cancelled = true; };
  }, [tenantKey, refreshKey]);

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied(''), 1500);
    } catch { /* clipboard not available */ }
  };

  const startSettingSecret = (u: WebhookAddress) => {
    setSettingSecretFor(u.url);
    setSecretDraft('');
    setSecretError('');
  };

  const toggleShowSecret = async (u: WebhookAddress) => {
    if (shownSecret[u.url]) {
      setShownSecret(({ [u.url]: _, ...rest }) => rest);
      return;
    }
    if (!u.settingsGroup || !u.secretField) return;
    try {
      const res = await companiesApi.webhookSecret(tenantKey, u.settingsGroup, u.secretField);
      setShownSecret(s => ({ ...s, [u.url]: res.data.value }));
      setShowError(({ [u.url]: _, ...rest }) => rest);
    } catch (err: any) {
      setShowError(s => ({ ...s, [u.url]: err.response?.data?.message || 'Could not load the secret' }));
    }
  };

  // A random 32-byte hex token, for couriers where we choose the token ourselves (e.g. Shiprocket)
  const generateSecret = () => {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    setSecretDraft(Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''));
    setSecretError('');
  };

  const saveSecret = async (u: WebhookAddress) => {
    if (!u.settingsGroup || !u.secretField) return;
    if (!secretDraft.trim()) { setSecretError('Enter a value'); return; }
    setSecretSaving(true);
    setSecretError('');
    try {
      await companiesApi.updateConfigGroup(tenantKey, u.settingsGroup, { [u.secretField]: secretDraft.trim() });
      // show what was just saved so it can be copied into the courier's panel straight away
      setShownSecret(s => ({ ...s, [u.url]: secretDraft.trim() }));
      setSettingSecretFor(null);
      await reload();
    } catch (err: any) {
      setSecretError(err.response?.data?.message || 'Failed to save');
    } finally {
      setSecretSaving(false);
    }
  };

  const badge = (text: string, tone: 'ok' | 'warn' | 'muted') => (
    <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
      tone === 'ok' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : tone === 'warn' ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-slate-50 text-slate-500 border-slate-200'}`}>{text}</span>
  );

  return (
    <SectionCard title="Webhook addresses">
      <p className="text-[12px] text-[#64748B] mb-3">
        Register these with the courier, shop or payment gateway for this company. Each one carries the company's key, so whatever arrives is applied to this company only.
        Where a secret is required, set it right here — it's the same value saved under that courier's or gateway's settings, without needing a separate credential editor.
      </p>
      {error && <p className="text-[12px] text-red-600">{error}</p>}
      {!urls && !error && <p className="text-[12px] text-[#94A3B8]">Loading…</p>}
      {urls && (
        <div className="flex flex-col divide-y divide-[#F1F5F9]">
          {urls.map(u => (
            <div key={u.url} className="py-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[13px] text-[#334155]">{u.label}</span>
                <div className="flex items-center gap-1.5">
                  {u.automatic && badge('Automatic', 'muted')}
                  {!u.authenticated && badge('No authentication', 'warn')}
                  {u.secretStatus && badge(u.secretStatus === 'set' ? 'Secret set' : 'Secret missing', u.secretStatus === 'set' ? 'ok' : 'warn')}
                  {u.secretStatus === 'set' && (
                    <button
                      onClick={() => toggleShowSecret(u)}
                      className="text-[10px] font-semibold text-[#00A86B] hover:underline"
                    >
                      {shownSecret[u.url] ? 'Hide' : 'Show'}
                    </button>
                  )}
                  {u.secretStatus && (
                    <button
                      onClick={() => startSettingSecret(u)}
                      className="text-[10px] font-semibold text-[#00A86B] hover:underline"
                    >
                      {u.secretStatus === 'set' ? 'Change' : 'Set secret'}
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <code data-testid="webhook-url" className="text-[11px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[6px] px-2 py-1 break-all flex-1">{u.url}</code>
                <button
                  onClick={() => copy(u.url)}
                  title="Copy"
                  className="p-1.5 rounded-[6px] text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5] transition-colors shrink-0"
                >
                  {copied === u.url ? <span className="text-[10px] font-semibold text-[#00A86B]">Copied</span> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              {shownSecret[u.url] && (
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] shrink-0">Secret</span>
                  <code data-testid="webhook-secret" className="text-[11px] text-[#475569] bg-[#FFFBEB] border border-[#FDE68A] rounded-[6px] px-2 py-1 break-all flex-1">{shownSecret[u.url]}</code>
                  <button
                    onClick={() => copy(shownSecret[u.url])}
                    title="Copy secret"
                    className="p-1.5 rounded-[6px] text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5] transition-colors shrink-0"
                  >
                    {copied === shownSecret[u.url] ? <span className="text-[10px] font-semibold text-[#00A86B]">Copied</span> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
              {showError[u.url] && <p className="text-[11px] text-red-500 mt-1">{showError[u.url]}</p>}
              <p className="text-[11px] text-[#94A3B8] mt-1">{u.how}</p>
              {settingSecretFor === u.url && (
                <div className="flex flex-col gap-1.5 mt-2 p-2.5 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      autoFocus
                      value={secretDraft}
                      onChange={e => setSecretDraft(e.target.value)}
                      placeholder="Paste the secret/token"
                      autoComplete="new-password"
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-[6px] border border-[#E2E8F0] text-[12px] text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B]"
                    />
                    <button onClick={generateSecret} disabled={secretSaving} title="Fill in a random token" className="text-[11px] font-semibold text-[#00A86B] px-2.5 py-1.5 rounded-[6px] border border-[#A7F3D0] hover:bg-[#ECFDF5] disabled:opacity-50">Generate</button>
                    <button onClick={() => setSettingSecretFor(null)} disabled={secretSaving} className="text-[11px] font-semibold text-[#64748B] px-2.5 py-1.5 rounded-[6px] border border-[#E2E8F0] hover:bg-white disabled:opacity-50">Cancel</button>
                    <button onClick={() => saveSecret(u)} disabled={secretSaving} className="text-[11px] font-semibold text-white px-2.5 py-1.5 rounded-[6px] bg-[#00A86B] hover:bg-[#008F5C] disabled:opacity-50">
                      {secretSaving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                  {secretError && <p className="text-[11px] text-red-500">{secretError}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}

const SECTION_ICONS: Record<string, LucideIcon> = {
  'Status': Activity,
  'Branding': Palette,
  'Invoice Billing & Tax Details': Receipt,
  'Domains': Globe,
  'Core / Security': ShieldCheck,
  'Courier Credentials': Truck,
  'Payment Gateways': CreditCard,
  'Notifications': Bell,
  'File Storage': HardDrive,
  'Webhook addresses': Webhook,
  'Email & phone verification': BadgeCheck,
  'KYC methods': IdCard,
  'Two-factor authentication': ShieldCheck,
  'Label design': Tag,
  'Scheduled jobs': CalendarClock,
};

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  const Icon = SECTION_ICONS[title] || Settings2;
  return (
    <section id={sectionId(title)} className="w-full bg-white rounded-2xl border border-[#EEF2F6] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_2px_8px_rgba(16,24,40,0.05)] scroll-mt-5">
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-[#F1F5F9]">
        <span className="w-8 h-8 rounded-lg bg-[#F0FDF4] text-[#00A86B] flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>
        <h3 className="text-[14px] font-semibold text-[#0F172A]">{title}</h3>
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function EditableDomainRow({ label, hint, value, placeholder, allowBlank, onSave }: {
  label: React.ReactNode; hint: string; value: string; placeholder: string; allowBlank?: boolean; onSave: (next: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const startEdit = () => { setDraft(value); setError(''); setEditing(true); };

  const save = async () => {
    if (!allowBlank && !draft.trim()) { setError('Required'); return; }
    setSaving(true);
    setError('');
    try {
      await onSave(draft.trim());
      setEditing(false);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-semibold text-[#64748B]">{label}</p>
        {!editing && (
          <button onClick={startEdit} className="p-1.5 rounded-[6px] text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5] transition-colors">
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {!editing ? (
        <>
          <p className="text-[13px] text-[#334155] mt-0.5">{value || (allowBlank ? 'Not set — using the shared backend address' : '—')}</p>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">{hint}</p>
        </>
      ) : (
        <div className="flex flex-col gap-2 mt-1.5">
          <input
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            className="border border-[#E2E8F0] rounded-[8px] px-3 py-2 text-[12px] text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors"
          />
          {error && <p className="text-[11px] text-red-500">{error}</p>}
          <div className="flex gap-2">
            <button onClick={() => setEditing(false)} disabled={saving} className="text-[12px] font-semibold text-[#64748B] px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] hover:bg-[#F8FAFC] disabled:opacity-50">Cancel</button>
            <button onClick={save} disabled={saving} className="text-[12px] font-semibold text-white px-3 py-1.5 rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C] disabled:opacity-50">
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Replaces a 16-row credentials list: which couriers this company's sellers may add at all (ShipexFrontend's
// Add Courier dropdown only offers what's enabled here) -- no per-company credential fields shown or editable
// here anymore, since sellers enter their own at Add Courier time. company.enabledCouriers undefined = every
// courier is enabled (every company predating this feature, and a freshly created one, start unrestricted);
// the first add/remove turns that into an explicit list. NOTE: 10 of the 16 couriers (the ones that don't
// validate a seller's submitted credentials against the real courier's own API) still need a company-level
// credential value set SOMEWHERE for a new company -- that configuration path no longer exists on this screen
// as of this change; flagged to the user, who chose to drop it here anyway.
function CourierMultiSelect({ tenantKey, allCourierKeys, courierLabels, optInCouriers = [], enabledCouriers, onSaved }: {
  tenantKey: string; allCourierKeys: string[]; courierLabels: Record<string, string>; optInCouriers?: string[]; enabledCouriers?: string[]; onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  // no list yet = every courier except the opt-in ones (same rule as the backend's utils/courierAvailability.js)
  const effective = enabledCouriers ?? allCourierKeys.filter(k => !optInCouriers.includes(k));
  const available = allCourierKeys.filter(k => !effective.includes(k));

  const update = async (next: string[]) => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(tenantKey, { enabledCouriers: next });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[11px] text-[#94A3B8]">Couriers this company's sellers can add. Each seller enters their own account credentials at Add Courier time.</p>
      <div className="flex flex-wrap gap-1.5">
        {effective.length === 0 && (
          <span className="text-[12px] text-[#94A3B8] italic">No couriers enabled — sellers won't be able to add any yet.</span>
        )}
        {effective.map(key => (
          <span key={key} className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-[#ECFDF5] border border-emerald-200 text-emerald-700 text-[12px] font-semibold">
            {courierLabels[key] || key}
            <button
              type="button"
              disabled={saving}
              onClick={() => update(effective.filter(k => k !== key))}
              aria-label={`Disable ${courierLabels[key] || key}`}
              className="p-0.5 rounded-full hover:bg-emerald-100 disabled:opacity-50"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
      {available.length > 0 && (
        <select
          value=""
          disabled={saving}
          onChange={e => { if (e.target.value) update([...effective, e.target.value]); }}
          className="w-full sm:w-60 h-9 px-2.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[12px] text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] disabled:opacity-50"
        >
          <option value="">+ Add a courier…</option>
          {available.map(key => <option key={key} value={key}>{courierLabels[key] || key}</option>)}
        </select>
      )}
    </div>
  );
}

function DomainsSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const saveField = (field: 'domain' | 'apiDomain', successMsg: string, clearedMsg?: string) => async (next: string) => {
    await companiesApi.updateBasic(company.tenantKey, { [field]: next });
    showToast('success', next ? successMsg : (clearedMsg || successMsg));
    onSaved();
  };

  return (
    <SectionCard title="Domains">
      <div className="flex flex-col gap-3">
        <EditableDomainRow
          label="Frontend Domain"
          hint="Where this company's app is reached. Point this domain's DNS at the shared frontend deployment."
          value={company.domains[0]?.hostname || ''}
          placeholder="app.acmelogistics.com"
          onSave={saveField('domain', 'Frontend domain saved — DNS may take a moment to catch up')}
        />
        <div className="pt-2 border-t border-[#F1F5F9]">
          <EditableDomainRow
            label={<>API Domain <span className="font-normal text-[#94A3B8]">(optional)</span></>}
            hint="Only changes the address handed to couriers, Razorpay and the AI-calling vendor as a callback URL. The app itself always calls the one shared backend, unchanged."
            value={company.apiDomain || ''}
            placeholder="api.acmelogistics.com"
            allowBlank
            onSave={saveField('apiDomain', 'API domain saved', 'API domain cleared — back to the shared address')}
          />
        </div>
      </div>
    </SectionCard>
  );
}

const DISABLE_BLURB: Record<string, string> = {
  login_only: 'Login blocked: its panel, login and API calls are refused, but its scheduled jobs and webhooks (courier tracking, Shopify / WooCommerce, Razorpay) keep running, so its data stays up to date.',
  full: 'Complete shutdown: its panel, login, API, webhooks and scheduled jobs are all stopped.',
};

const STATUS_INFO: Record<string, { label: string; tone: string; blurb: string }> = {
  onboarding: { label: 'Onboarding', tone: 'bg-amber-50 text-amber-700 border-amber-200', blurb: 'Already serving real traffic on its registered domain(s) — this just means setup isn’t marked complete yet.' },
  active: { label: 'Active', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200', blurb: 'Serving real traffic normally.' },
  suspended: { label: 'Suspended', tone: 'bg-red-50 text-red-700 border-red-200', blurb: 'Refused outright: its domain(s), webhooks and API domain all get a clear refusal instead of being served.' },
  disabled: { label: 'Disabled', tone: 'bg-slate-100 text-slate-600 border-slate-300', blurb: 'Refused outright: its domain(s), webhooks and API domain all get a clear refusal instead of being served.' },
};

function StatusSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [confirmingDisable, setConfirmingDisable] = useState(false);
  const [disableMode, setDisableMode] = useState<'login_only' | 'full'>('login_only');
  const [shutdownConfirmed, setShutdownConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const info = STATUS_INFO[company.status] || STATUS_INFO.disabled;
  const isOff = company.status === 'suspended' || company.status === 'disabled';
  const blurb = isOff ? DISABLE_BLURB[company.disableMode === 'login_only' ? 'login_only' : 'full'] : info.blurb;

  const setStatus = async (status: string) => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, status === 'active' ? { status } : { status, disableMode });
      setConfirmingDisable(false);
      setShutdownConfirmed(false);
      showToast(
        'success',
        status === 'active' ? 'Company enabled' : disableMode === 'login_only' ? 'Login blocked (jobs and webhooks keep running)' : 'Company completely shut down'
      );
      onSaved();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update status');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Status">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <span className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border ${info.tone}`}>{info.label}</span>
          {isOff && (
            <span className={`ml-2 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${company.disableMode === 'login_only' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
              {company.disableMode === 'login_only' ? 'Login blocked only' : 'Complete shutdown'}
            </span>
          )}
          <p className="text-[11px] text-[#94A3B8] mt-1.5 max-w-md">{blurb}</p>
        </div>
        {company.isDefaultTenant ? (
          <p className="text-[11px] text-[#94A3B8]">The platform's own company can't be disabled from here.</p>
        ) : company.status === 'active' || company.status === 'onboarding' ? (
          <button
            onClick={() => { setDisableMode('login_only'); setShutdownConfirmed(false); setConfirmingDisable(true); }}
            disabled={saving}
            className="text-[12px] font-semibold text-red-600 px-3 py-1.5 rounded-[8px] border border-red-200 hover:bg-red-50 disabled:opacity-50 shrink-0"
          >
            Disable
          </button>
        ) : (
          <button
            onClick={() => setStatus('active')}
            disabled={saving}
            className="text-[12px] font-semibold text-white px-3 py-1.5 rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C] disabled:opacity-50 shrink-0"
          >
            {saving ? 'Enabling…' : 'Enable'}
          </button>
        )}
      </div>
      {confirmingDisable && (
        <div className="mt-3 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[12px] font-semibold text-[#0F172A]">How do you want to disable {company.displayName}?</p>

          <label className={`mt-2.5 flex items-start gap-2.5 rounded-[8px] border p-2.5 cursor-pointer ${disableMode === 'login_only' ? 'border-amber-300 bg-amber-50' : 'border-[#E2E8F0] bg-white'}`}>
            <input type="radio" name="disableMode" className="mt-0.5 accent-amber-600" checked={disableMode === 'login_only'} onChange={() => { setDisableMode('login_only'); setShutdownConfirmed(false); }} />
            <span>
              <span className="block text-[12px] font-semibold text-[#0F172A]">Block login only (recommended)</span>
              <span className="block text-[11px] text-[#475569] mt-0.5">Its users can't log in or use the panel / API. Scheduled jobs (tracking, NDR, COD, invoices) and webhooks (courier tracking, Shopify / WooCommerce, Razorpay) keep running, so nothing is missed and its data is up to date when you enable it again.</span>
            </span>
          </label>

          <label className={`mt-2 flex items-start gap-2.5 rounded-[8px] border p-2.5 cursor-pointer ${disableMode === 'full' ? 'border-red-300 bg-red-50' : 'border-[#E2E8F0] bg-white'}`}>
            <input type="radio" name="disableMode" className="mt-0.5 accent-red-600" checked={disableMode === 'full'} onChange={() => setDisableMode('full')} />
            <span>
              <span className="block text-[12px] font-semibold text-[#0F172A]">Complete shutdown</span>
              <span className="block text-[11px] text-[#475569] mt-0.5">Everything stops: login, panel, API, webhooks and scheduled jobs.</span>
            </span>
          </label>

          {disableMode === 'full' && (
            <div className="mt-2.5 rounded-[8px] border border-red-300 bg-red-50 p-2.5">
              <p className="text-[12px] font-bold text-red-700">⚠️ Warning: complete shutdown</p>
              <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[11px] text-red-800">
                <li>Its users can't log in; its domain(s) and API domain refuse every request.</li>
                <li>Courier tracking updates are refused — shipment statuses stop updating and those scans are lost.</li>
                <li>Shopify / WooCommerce orders are not received, and Razorpay payments / recharges are not credited.</li>
                <li>Scheduled jobs stop: tracking sync, NDR actions, COD remittance, invoices, RTO and weight-discrepancy checks.</li>
                <li>When you enable it again, what came in meanwhile is not replayed — only the next tracking sync brings shipment statuses back up to date. Orders and payments sent during the shutdown must be checked by hand.</li>
              </ul>
              <label className="mt-2 flex items-center gap-2 text-[11px] font-semibold text-red-800 cursor-pointer">
                <input type="checkbox" className="accent-red-600" checked={shutdownConfirmed} onChange={(e) => setShutdownConfirmed(e.target.checked)} />
                I understand that everything for this company will stop.
              </label>
            </div>
          )}

          <div className="flex gap-2 mt-2.5">
            <button
              onClick={() => setStatus('disabled')}
              disabled={saving || (disableMode === 'full' && !shutdownConfirmed)}
              className={`px-3 py-1.5 rounded-[8px] text-white text-[12px] font-semibold disabled:opacity-50 ${disableMode === 'full' ? 'bg-red-600' : 'bg-amber-600'}`}
            >
              {saving ? 'Disabling…' : disableMode === 'full' ? 'Shut down completely' : 'Block login'}
            </button>
            <button onClick={() => setConfirmingDisable(false)} disabled={saving} className="px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] text-[12px] text-[#475569] bg-white">Cancel</button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}

function CompanyDetailsModal({ company, onClose, onSaved, showToast }: {
  company: CompanySummary; onClose: () => void; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  // No Company Name field here on purpose — the domain already identifies the company (shown right
  // below the name in the header), so a second, editable name here was redundant.
  const [supportEmail, setSupportEmail] = useState(company.branding?.supportEmail || '');
  const [supportPhone, setSupportPhone] = useState(company.branding?.supportPhone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await companiesApi.updateBasic(company.tenantKey, {
        supportEmail: supportEmail.trim() || undefined,
        supportPhone: supportPhone.trim() || undefined,
      });
      showToast('success', 'Company details saved');
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 md:p-4" onClick={onClose}>
      <div className="bg-white rounded-t-[20px] md:rounded-[12px] shadow-xl w-full md:max-w-md relative max-h-[85vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <h3 className="text-[14px] font-semibold text-[#0F172A]">Company Details</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F8FAFC]"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-[#64748B]">Support Email</label>
            <input value={supportEmail} onChange={e => setSupportEmail(e.target.value)} placeholder="support@acmelogistics.com" name="company-support-email" autoComplete="off" className="border border-[#E2E8F0] rounded-[8px] px-3 py-2 text-[12px] text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-[#64748B]">Support Phone</label>
            <input value={supportPhone} onChange={e => setSupportPhone(e.target.value)} placeholder="+91 90000 00000" name="company-support-phone" autoComplete="off" className="border border-[#E2E8F0] rounded-[8px] px-3 py-2 text-[12px] text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors" />
          </div>
          {error && <p className="text-[11px] text-red-500">{error}</p>}
        </div>
        <div className="flex justify-end gap-2.5 px-5 py-4 border-t border-[#E2E8F0] shrink-0">
          <button onClick={onClose} className="text-[12px] font-semibold text-[#64748B] px-4 py-2 rounded-[8px] border border-[#E2E8F0] hover:bg-[#F8FAFC]">Cancel</button>
          <button onClick={save} disabled={saving} className="text-[12px] font-semibold text-white px-4 py-2 rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C] disabled:opacity-50">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

function BrandingSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [uploading, setUploading] = useState<'logo' | 'favicon' | 'emptyState' | null>(null);
  const [primaryColor, setPrimaryColor] = useState(company.branding?.colors?.primary || '#00A86B');
  const [secondaryColor, setSecondaryColor] = useState(company.branding?.colors?.secondary || '');
  const [savingColors, setSavingColors] = useState(false);

  // Re-sync the color fields if a different company's data loads into this
  // same mounted section (list -> detail -> back -> a different company).
  useEffect(() => {
    setPrimaryColor(company.branding?.colors?.primary || '#00A86B');
    setSecondaryColor(company.branding?.colors?.secondary || '');
  }, [company.tenantKey, company.branding?.colors?.primary, company.branding?.colors?.secondary]);

  const colorsChanged = primaryColor !== (company.branding?.colors?.primary || '#00A86B')
    || secondaryColor !== (company.branding?.colors?.secondary || '');

  const handleReplace = async (kind: 'logo' | 'favicon' | 'emptyState', file: File) => {
    setUploading(kind);
    try {
      await companiesApi.uploadBrandingAsset(company.tenantKey, kind, file);
      onSaved();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || `Failed to update ${kind}`);
    } finally {
      setUploading(null);
    }
  };

  const saveColors = async () => {
    setSavingColors(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, {
        colors: { primary: primaryColor, ...(secondaryColor ? { secondary: secondaryColor } : {}) },
      });
      showToast('success', 'Colors updated');
      onSaved();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update colors');
    } finally {
      setSavingColors(false);
    }
  };

  return (
    <SectionCard title="Branding">
      <div className="grid grid-cols-2 gap-4">
        <ImageDimensionUpload
          label="Logo"
          {...LOGO_SHAPE}
          value={company.branding?.logoUrl || null}
          onFileValidated={file => handleReplace('logo', file)}
        />
        <ImageDimensionUpload
          label="Favicon"
          {...FAVICON_SHAPE}
          value={company.branding?.faviconUrl || null}
          onFileValidated={file => handleReplace('favicon', file)}
        />
        <ImageDimensionUpload
          label="Empty state picture"
          {...EMPTY_STATE_SHAPE}
          value={company.branding?.emptyStateImageUrl || null}
          onFileValidated={file => handleReplace('emptyState', file)}
        />
      </div>
      {uploading && <p className="text-[11px] text-[#94A3B8] mt-2">Uploading {uploading}…</p>}
      <p className="text-[11px] text-[#94A3B8] mt-2">Shown in an empty table or list (e.g. "no orders found"). Leave unset to use the platform's default picture.</p>

      <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-[#E2E8F0]">
        <ColorField label="Primary Color" value={primaryColor} onChange={setPrimaryColor} required />
        <ColorField label="Secondary Color" value={secondaryColor} onChange={setSecondaryColor} />
      </div>
      <div className="flex justify-end mt-2">
        <button
          onClick={saveColors}
          disabled={savingColors || !colorsChanged}
          className="text-[12px] font-semibold text-white px-4 py-2 rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C] disabled:opacity-50"
        >
          {savingColors ? 'Saving…' : 'Save colors'}
        </button>
      </div>
    </SectionCard>
  );
}

// What is still the platform's for every company, said out loud when someone turns jobs on.
// Keep in step with the backend: every outside account (couriers, payments, WhatsApp / email, KYC, AI calling) is per company now.
const STILL_SHARED = 'the wording printed on invoices, manifests and emails and spoken in the AI-call script, which still carries the Shipex India name';

// Enabled = users verify this contact with an OTP in KYC; disabled = it is marked verified automatically.
function VerificationSwitch({ label, autoVerified, onToggle, disabled }: {
  label: string; autoVerified: boolean; onToggle: () => void; disabled?: boolean;
}) {
  const enabled = !autoVerified;
  return (
    <div className="flex items-center justify-between gap-4 rounded-[8px] border border-[#E2E8F0] p-3">
      <div>
        <p className="text-[13px] text-[#334155]">{label}</p>
        <p className="text-[11px] text-[#94A3B8] mt-0.5">
          {enabled ? 'Enabled: new users verify with an OTP in KYC.' : 'Disabled: new users are marked verified automatically, no OTP in KYC.'}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={label}
        disabled={disabled}
        onClick={onToggle}
        className={`relative w-10 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${enabled ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${enabled ? 'translate-x-4' : ''}`} />
      </button>
    </div>
  );
}

function ContactVerificationSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [saving, setSaving] = useState(false);

  const save = async (field: 'autoVerifyEmail' | 'autoVerifyPhone', next: boolean, what: string) => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, { [field]: next });
      showToast('success', next ? `${what} verification disabled (auto-verified)` : `${what} verification enabled`);
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      showToast('error', message || 'Failed to update verification setting');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Email & phone verification">
      <div className="flex flex-col gap-3">
        <VerificationSwitch
          label="Email verification"
          autoVerified={company.autoVerifyEmail === true}
          disabled={saving}
          onToggle={() => save('autoVerifyEmail', !(company.autoVerifyEmail === true), 'Email')}
        />
        <VerificationSwitch
          label="Phone verification"
          autoVerified={company.autoVerifyPhone === true}
          disabled={saving}
          onToggle={() => save('autoVerifyPhone', !(company.autoVerifyPhone === true), 'Phone')}
        />
        <p className="text-[11px] text-[#94A3B8]">Applies to users who register after the change; existing users are not changed.</p>
        <RegistrationOtpSwitch company={company} onSaved={onSaved} showToast={showToast} />
      </div>
    </SectionCard>
  );
}

// OTP for email + mobile on the register page (stops bot sign-ups). Off = register as before, verify in KYC.
function RegistrationOtpSwitch({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  // an older backend does not know this setting: show nothing rather than a switch that cannot work
  if (typeof company.registrationOtp !== 'boolean') return null;
  const on = company.registrationOtp;

  const toggle = async () => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, { registrationOtp: !on });
      showToast('success', !on ? 'OTP at registration enabled' : 'OTP at registration disabled');
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      showToast('error', message || 'Failed to update OTP at registration');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-1 flex items-start justify-between gap-4 rounded-[8px] border border-[#E2E8F0] p-3">
      <div>
        <p className="text-[13px] text-[#334155]">OTP at registration</p>
        <p className="text-[11px] text-[#94A3B8] mt-0.5">
          {on
            ? 'Enabled: new users must verify their email and mobile number with an OTP before the account is created. Both then show as verified in KYC.'
            : 'Disabled: users register without OTP; email and mobile are verified later in KYC.'}
        </p>
        {on && (
          <p className="text-[11px] text-amber-700 mt-1">
            Mobile OTPs are sent by SMS through this company&apos;s own SMS account (Notifications settings). Without it, nobody can register.
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="OTP at registration"
        disabled={saving}
        onClick={toggle}
        className={`relative w-10 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${on ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${on ? 'translate-x-4' : ''}`} />
      </button>
    </div>
  );
}

// Which KYC routes this company's sellers are offered. At least one stays on (the backend refuses to save neither).
function KycMethodsSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [saving, setSaving] = useState(false);

  // an older backend does not know this setting: show nothing rather than a switch that cannot work
  if (!company.kycMethods) return null;
  const { ekyc, manual } = company.kycMethods;

  const save = async (next: { ekyc: boolean; manual: boolean }, what: string) => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, { kycMethods: next });
      showToast('success', `${what} updated`);
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      showToast('error', message || 'Failed to update KYC methods');
    } finally {
      setSaving(false);
    }
  };

  const rows = [
    {
      key: 'ekyc' as const, label: 'e-KYC', on: ekyc,
      desc: "Instant verification of PAN, Aadhaar, bank account and GSTIN through this company's own Cashfree account (Payments tab).",
    },
    {
      key: 'manual' as const, label: 'Manual KYC', on: manual,
      desc: "The seller uploads documents and an admin approves them (2-3 business days). Needs this company's own storage (S3) to be set up.",
    },
  ];

  return (
    <SectionCard title="KYC methods">
      <div className="flex flex-col gap-3">
        {rows.map((r) => {
          const isLastOn = r.on && (ekyc ? 1 : 0) + (manual ? 1 : 0) === 1;
          return (
            <div key={r.key} className="flex items-center justify-between gap-4 rounded-[8px] border border-[#E2E8F0] p-3">
              <div>
                <p className="text-[13px] text-[#334155]">{r.label}</p>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">{r.desc}</p>
                {isLastOn && <p className="text-[11px] text-[#B45309] mt-0.5">At least one method must stay on.</p>}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={r.on}
                aria-label={r.label}
                disabled={saving || isLastOn}
                onClick={() => save({ ekyc: r.key === 'ekyc' ? !r.on : ekyc, manual: r.key === 'manual' ? !r.on : manual }, r.label)}
                className={`relative w-10 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${r.on ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${r.on ? 'translate-x-4' : ''}`} />
              </button>
            </div>
          );
        })}
        <p className="text-[11px] text-[#94A3B8]">When both are on, sellers choose; when only one is on, they go straight into it. Sellers already verified are not affected.</p>
      </div>
    </SectionCard>
  );
}

// Whether this company's sellers are offered two-factor login: the Settings option and the OTP step at login.
function TwoFactorSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [saving, setSaving] = useState(false);

  // an older backend does not know this setting: show nothing rather than a switch that cannot work
  if (typeof company.twoFactorEnabled !== 'boolean') return null;
  const on = company.twoFactorEnabled;

  const toggle = async () => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, { twoFactorEnabled: !on });
      showToast('success', `Two-factor authentication ${on ? 'disabled' : 'enabled'} for ${company.displayName}`);
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      showToast('error', message || 'Failed to update two-factor authentication');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Two-factor authentication">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4 rounded-[8px] border border-[#E2E8F0] p-3">
          <div>
            <p className="text-[13px] text-[#334155]">{on ? 'Enabled' : 'Disabled'}</p>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              Sellers get a Two-Factor Authentication option in Settings and can turn on an OTP at login. Needs this company's SMS account to be set up.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Two-factor authentication"
            disabled={saving}
            onClick={toggle}
            className={`relative w-10 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${on ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${on ? 'translate-x-4' : ''}`} />
          </button>
        </div>
        <p className="text-[11px] text-[#94A3B8]">
          {company.isDefaultTenant
            ? 'This switch controls the option in the Shipex panel. QuickPost always offers it, and sellers who turned it on are asked for an OTP in both.'
            : 'Turning this off stops the OTP step for everyone at this company. Their own choice is kept for when it is turned back on.'}
        </p>
      </div>
    </SectionCard>
  );
}

// Which payment gateway this company's wallet recharges go through. A switch, so recharges can be moved to the
// other gateway at once when one has trouble. The backend refuses a gateway whose keys are not saved yet.
// Shown inside the "Payment Gateways" card, under the gateway keys.
function PaymentGatewaySwitch({ company, groupStatus, onSaved, showToast }: {
  company: CompanySummary; groupStatus: GroupStatusMap; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState<'razorpay' | 'cashfree' | null>(null);

  // an older backend does not know this setting: show nothing rather than a switch that cannot work
  if (!company.paymentGateway) return null;
  const current = company.paymentGateway;

  const options: { key: 'razorpay' | 'cashfree'; label: string; group: string; desc: string }[] = [
    { key: 'razorpay', label: 'Razorpay', group: 'payments.razorpay', desc: 'Razorpay checkout. Needs the Razorpay keys (Payment Gateways > Razorpay).' },
    { key: 'cashfree', label: 'Cashfree', group: 'payments.cashfreePg', desc: 'Cashfree checkout. Needs the Cashfree Payment Gateway keys (Payment Gateways > Cashfree Payment Gateway), not the KYC verification keys.' },
  ];

  const save = async (next: 'razorpay' | 'cashfree') => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, { paymentGateway: next });
      showToast('success', `Recharges now go through ${next === 'cashfree' ? 'Cashfree' : 'Razorpay'}`);
      setConfirming(null);
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      showToast('error', message || 'Failed to switch the payment gateway');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 pt-4 border-t border-[#F1F5F9]">
      <p className="text-[13px] font-semibold text-[#0F172A]">Active gateway for wallet recharges</p>
      <p className="text-[11px] text-[#94A3B8] mt-0.5 mb-3">Switch to the other gateway if this one has trouble.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {options.map((o) => {
          const selected = current === o.key;
          const configured = groupStatus[o.group] === 'set';
          return (
            <button
              key={o.key}
              type="button"
              disabled={saving || selected}
              onClick={() => setConfirming(o.key)}
              className={`text-left rounded-[10px] border-2 p-3 transition-colors disabled:cursor-default ${selected ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}
            >
              <div className="flex items-start gap-2.5">
                <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${selected ? 'border-[#00A86B]' : 'border-[#CBD5E1]'}`}>
                  {selected && <span className="w-2 h-2 rounded-full bg-[#00A86B]" />}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`text-[13px] font-semibold ${selected ? 'text-[#00A86B]' : 'text-[#334155]'}`}>{o.label}{selected && ' (active)'}</p>
                    <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${configured ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                      {configured ? 'Keys saved' : 'Keys not saved'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">{o.desc}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {confirming && (
        <div className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <p className="text-[12px] text-amber-800 flex-1">
            Switch {company.displayName}&apos;s wallet recharges to <b>{confirming === 'cashfree' ? 'Cashfree' : 'Razorpay'}</b>? New recharges open its checkout at once.
            Payments already started on {confirming === 'cashfree' ? 'Razorpay' : 'Cashfree'} are still credited.
          </p>
          <div className="flex gap-2 shrink-0">
            <button type="button" disabled={saving} onClick={() => setConfirming(null)} className="px-3 h-8 rounded-full border border-[#E2E8F0] bg-white text-[12px] font-semibold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-50">Cancel</button>
            <button type="button" disabled={saving} onClick={() => save(confirming)} className="px-3 h-8 rounded-full bg-[#00A86B] hover:bg-[#009B63] text-white text-[12px] font-semibold disabled:opacity-50">{saving ? 'Switching…' : 'Switch'}</button>
          </div>
        </div>
      )}

      <p className="text-[11px] text-[#94A3B8] mt-3">
        Applies to every panel of this company{company.isDefaultTenant ? ' (QuickPost and ShipexIndia)' : ''}. Cashfree also needs this company&apos;s website domain whitelisted in the Cashfree dashboard (Developers &gt; Whitelisting) before live payments work.
      </p>
    </div>
  );
}

// Which shipping-label design this company's sellers download (and see in their Label Customization preview).
function LabelTemplateSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [saving, setSaving] = useState(false);

  // an older backend does not know this setting: show nothing rather than a chooser that cannot work
  if (!company.labelTemplate) return null;
  const current = company.labelTemplate;

  const choose = async (next: LabelTemplate) => {
    if (next === current) return;
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, { labelTemplate: next });
      showToast('success', 'Label design updated');
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      showToast('error', message || 'Failed to update label design');
    } finally {
      setSaving(false);
    }
  };

  const options: { key: LabelTemplate; label: string; desc: string; preview: React.ReactNode }[] = [
    { key: 'classic', label: 'Classic label', desc: 'Ship to with logo top-right, then order, shipment and product details. Solid black headings and a boxed item table.', preview: <ClassicLabelPreview /> },
    { key: 'modern', label: 'Modern label', desc: 'Same order as Classic with a lighter style: outline headings, rounded COD badge, open item table and the seller brand under the logo.', preview: <ModernLabelPreview /> },
  ];

  return (
    <SectionCard title="Label design">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {options.map((o) => {
          const selected = current === o.key;
          return (
            <button
              key={o.key}
              type="button"
              disabled={saving}
              onClick={() => choose(o.key)}
              className={`text-left rounded-[10px] border-2 p-3 transition-colors disabled:opacity-60 ${selected ? 'border-[#00A86B] bg-[#F0FDF4]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}
            >
              <div className="flex items-start gap-2.5 mb-3">
                <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${selected ? 'border-[#00A86B]' : 'border-[#CBD5E1]'}`}>
                  {selected && <span className="w-2 h-2 rounded-full bg-[#00A86B]" />}
                </span>
                <div>
                  <p className={`text-[13px] font-semibold ${selected ? 'text-[#00A86B]' : 'text-[#334155]'}`}>{o.label}{selected && ' (selected)'}</p>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">{o.desc}</p>
                </div>
              </div>
              {o.preview}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-[#94A3B8] mt-3">Applies to every label this company's sellers download from now on; their hide / show options and logo work the same on both designs.</p>
    </SectionCard>
  );
}

function JobsSection({ company, onSaved, showToast }: {
  company: CompanySummary; onSaved: () => void; showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  // an older backend does not know this setting: show nothing rather than a switch that cannot work
  if (typeof company.jobsEnabled !== 'boolean') return null;

  const save = async (next: boolean) => {
    setSaving(true);
    try {
      await companiesApi.updateBasic(company.tenantKey, { jobsEnabled: next });
      setConfirming(false);
      showToast('success', next ? 'Scheduled jobs turned on' : 'Scheduled jobs turned off');
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      showToast('error', message || 'Failed to update scheduled jobs');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Scheduled jobs">
      {company.isDefaultTenant ? (
        <p className="text-[12px] text-[#64748B]">This is the platform&apos;s own company: its scheduled jobs already run as part of the platform, so there is nothing to switch here.</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[13px] text-[#334155]">Run the scheduled jobs for this company</p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">NDR retries, COD remittance, tracking sync, invoices, RTO, weight-discrepancy and the other timed jobs.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={company.jobsEnabled}
              aria-label="Run scheduled jobs for this company"
              disabled={saving}
              onClick={() => (company.jobsEnabled ? save(false) : setConfirming(true))}
              className={`relative w-10 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${company.jobsEnabled ? 'bg-[#00A86B]' : 'bg-[#CBD5E1]'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${company.jobsEnabled ? 'translate-x-4' : ''}`} />
            </button>
          </div>

          {company.status !== 'active' && !((company.status === 'suspended' || company.status === 'disabled') && company.disableMode === 'login_only') && (
            <p className="text-[11px] text-amber-700 mt-3">Jobs only run for companies that are Active or have only their login blocked (this one is {company.status}{company.status === 'disabled' || company.status === 'suspended' ? ', complete shutdown' : ''}).</p>
          )}

          {confirming && (
            <div className="mt-4 rounded-[8px] border border-amber-200 bg-amber-50 p-3" data-testid="jobs-confirm">
              <p className="text-[12px] font-semibold text-amber-800">Before you turn this on</p>
              <ul className="list-disc pl-4 mt-1.5 flex flex-col gap-1 text-[12px] text-amber-800">
                <li>The jobs will start reading and updating this company&apos;s own database on their schedules, using this company&apos;s own accounts (couriers, WhatsApp, email, payments, KYC, AI calling). An account that is not set up for this company makes that step fail or be skipped for it (it is logged; the platform&apos;s account is never used instead).</li>
                <li>Still the platform&apos;s, for every company: {STILL_SHARED}. Documents and messages a job produces carry that wording.</li>
              </ul>
              <div className="flex gap-2 mt-3">
                <button type="button" disabled={saving} onClick={() => save(true)} className="px-3 py-1.5 rounded-[8px] bg-[#00A86B] text-white text-[12px] font-semibold disabled:opacity-50">Turn on</button>
                <button type="button" disabled={saving} onClick={() => setConfirming(false)} className="px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] text-[12px] text-[#475569] bg-white">Cancel</button>
              </div>
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
}

function GroupEditModal({ tenantKey, category, keyName, groupKey, serverFields, onClose, onSaved }: {
  tenantKey: string; category: string; keyName: string; groupKey: string; serverFields?: ConfigFieldHint[]; onClose: () => void; onSaved: () => void;
}) {
  // The backend's own field list wins (courier groups); the generic hints below are the fallback
  // for groups it does not list yet and for an older backend.
  const fields = serverFields && serverFields.length ? serverFields : fieldHintsFor(category, keyName);
  const [values, setValues] = useState<Record<string, string>>({});
  const [secretSet, setSecretSet] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Notification settings: show what is already saved (secrets only as "saved").
  useEffect(() => {
    if (!groupKey.startsWith('notifications.')) return;
    let cancelled = false;
    companiesApi.configGroupValues(tenantKey, groupKey)
      .then(res => { if (!cancelled) { setValues(res.data.values || {}); setSecretSet(res.data.secretSet || {}); } })
      .catch(() => { /* the form still works blank */ });
    return () => { cancelled = true; };
  }, [tenantKey, groupKey]);

  const handleSave = async () => {
    const populated = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== ''));
    if (Object.keys(populated).length === 0) {
      setError('Fill in at least one field');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await companiesApi.updateConfigGroup(tenantKey, groupKey, populated);
      onSaved();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end md:items-center justify-center z-50 md:p-4" onClick={onClose}>
      <div className="bg-white rounded-t-[20px] md:rounded-[12px] shadow-xl w-full md:max-w-md relative max-h-[85vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <h3 className="text-[14px] font-semibold text-[#0F172A]">{GROUP_LABELS[keyName] || keyName}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F8FAFC]"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto min-h-0">
          <p className="text-[11px] text-[#94A3B8]">Only fields you fill in here are saved — leave the rest blank to keep them unset.{groupKey.startsWith('notifications.') && ' Keys and passwords are never shown; a field marked "saved" keeps its value unless you type a new one.'}</p>
          {fields.map(f => (
            <div key={f.key} className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-[#64748B]">{f.label}</label>
              <input
                type={f.secret ? 'password' : 'text'}
                value={values[f.key] || ''}
                onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
                autoComplete={f.secret ? 'new-password' : 'off'}
                placeholder={f.secret && secretSet[f.key] ? 'Saved — leave blank to keep' : undefined}
                className="border border-[#E2E8F0] rounded-[8px] px-3 py-2 text-[12px] text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#00A86B]/40 focus:border-[#00A86B] transition-colors"
              />
            </div>
          ))}
          {error && <p className="text-[11px] text-red-500">{error}</p>}
        </div>
        <div className="flex justify-end gap-2.5 px-5 py-4 border-t border-[#E2E8F0] shrink-0">
          <button onClick={onClose} className="text-[12px] font-semibold text-[#64748B] px-4 py-2 rounded-[8px] border border-[#E2E8F0] hover:bg-[#F8FAFC]">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="text-[12px] font-semibold text-white px-4 py-2 rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C] disabled:opacity-50">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}


function BillingDetailsSection({ company, onSaved, showToast }: { company: CompanySummary; onSaved: () => void; showToast: (type: 'success' | 'error', msg: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const bd = company.billingDetails || {};
  const [companyName, setCompanyName] = useState(bd.companyName || '');
  const [address, setAddress] = useState(bd.address || '');
  const [phone, setPhone] = useState(bd.phone || '');
  const [email, setEmail] = useState(bd.email || '');
  const [gstin, setGstin] = useState(bd.gstin || '');
  const [pan, setPan] = useState(bd.pan || '');
  const [cin, setCin] = useState(bd.cin || '');
  const [invoicePrefix, setInvoicePrefix] = useState(bd.invoicePrefix || '');
  const [accountName, setAccountName] = useState(bd.bank?.accountName || '');
  const [accountNumber, setAccountNumber] = useState(bd.bank?.accountNumber || '');
  const [bankName, setBankName] = useState(bd.bank?.bankName || '');
  const [ifsc, setIfsc] = useState(bd.bank?.ifsc || '');

  const startEdit = () => {
    setCompanyName(bd.companyName || '');
    setAddress(bd.address || '');
    setPhone(bd.phone || '');
    setEmail(bd.email || '');
    setGstin(bd.gstin || '');
    setPan(bd.pan || '');
    setCin(bd.cin || '');
    setInvoicePrefix(bd.invoicePrefix || '');
    setAccountName(bd.bank?.accountName || '');
    setAccountNumber(bd.bank?.accountNumber || '');
    setBankName(bd.bank?.bankName || '');
    setIfsc(bd.bank?.ifsc || '');
    setError('');
    setEditing(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await companiesApi.updateBasic(company.tenantKey, {
        billingDetails: {
          companyName: companyName.trim(),
          address: address.trim(),
          phone: phone.trim(),
          email: email.trim(),
          gstin: gstin.trim(),
          pan: pan.trim(),
          cin: cin.trim(),
          invoicePrefix: invoicePrefix.trim().toUpperCase(),
          bank: {
            accountName: accountName.trim(),
            accountNumber: accountNumber.trim(),
            bankName: bankName.trim(),
            ifsc: ifsc.trim(),
          },
        },
      });
      setEditing(false);
      onSaved();
      showToast('success', 'Billing details updated');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save billing details');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Invoice Billing & Tax Details">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[12px] text-[#64748B]">These details appear on tax invoices, manifests, and billing receipts generated for this company.</p>
        {!editing && (
          <button onClick={startEdit} className="p-1.5 rounded-[6px] text-[#94A3B8] hover:text-[#00A86B] hover:bg-[#ECFDF5] transition-colors">
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {!editing ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px] text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] p-4 rounded-[10px]">
          <div>
            <p><strong className="text-[#0F172A]">Company Name:</strong> {bd.companyName || 'Default / Not set'}</p>
            <p className="mt-1"><strong className="text-[#0F172A]">Address:</strong> {bd.address || '—'}</p>
            <p className="mt-1"><strong className="text-[#0F172A]">Phone:</strong> {bd.phone || '—'}</p>
            <p className="mt-1"><strong className="text-[#0F172A]">Email:</strong> {bd.email || '—'}</p>
            <p className="mt-1"><strong className="text-[#0F172A]">Invoice Prefix:</strong> {bd.invoicePrefix || 'Default (QPS / SFC)'}</p>
          </div>
          <div>
            <p><strong className="text-[#0F172A]">GSTIN:</strong> {bd.gstin || '—'}</p>
            <p className="mt-1"><strong className="text-[#0F172A]">PAN:</strong> {bd.pan || '—'}</p>
            <p className="mt-1"><strong className="text-[#0F172A]">CIN:</strong> {bd.cin || '—'}</p>
            <p className="mt-1"><strong className="text-[#0F172A]">Bank:</strong> {bd.bank?.bankName ? `${bd.bank.bankName} (${bd.bank.accountNumber || ''})` : '—'}</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[10px]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">Legal Billing Name</label>
              <input value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="e.g. Quickpost360 Services Pvt Ltd" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">GSTIN</label>
              <input value={gstin} onChange={e => setGstin(e.target.value)} placeholder="06AABCQ1885H1ZC" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">Phone</label>
              <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91-9813981344" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">Email</label>
              <input value={email} onChange={e => setEmail(e.target.value)} placeholder="support@quickpost.in" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">Invoice Number Prefix</label>
              <input value={invoicePrefix} onChange={e => setInvoicePrefix(e.target.value)} placeholder="e.g. QPS, SHX, ACME" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">PAN</label>
              <input value={pan} onChange={e => setPan(e.target.value)} placeholder="PAN Number" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div className="md:col-span-2">
              <label className="text-[11px] font-semibold text-[#64748B]">Registered Address</label>
              <input value={address} onChange={e => setAddress(e.target.value)} placeholder="Registered office address" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">CIN</label>
              <input value={cin} onChange={e => setCin(e.target.value)} placeholder="Corporate Identity Number" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">Bank Name</label>
              <input value={bankName} onChange={e => setBankName(e.target.value)} placeholder="Indusind Bank Limited" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">Bank Account Name</label>
              <input value={accountName} onChange={e => setAccountName(e.target.value)} placeholder="Account Name" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">Account Number</label>
              <input value={accountNumber} onChange={e => setAccountNumber(e.target.value)} placeholder="Account Number" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#64748B]">IFSC Code</label>
              <input value={ifsc} onChange={e => setIfsc(e.target.value)} placeholder="INDB0000673" className="w-full mt-1 border border-[#E2E8F0] rounded-[6px] px-2.5 py-1.5 text-[12px]" />
            </div>
          </div>
          {error && <p className="text-[11px] text-red-500">{error}</p>}
          <div className="flex justify-end gap-2 mt-2">
            <button onClick={() => setEditing(false)} disabled={saving} className="text-[12px] font-semibold text-[#64748B] px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] hover:bg-[#F8FAFC]">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="text-[12px] font-semibold text-white px-3 py-1.5 rounded-[8px] bg-[#00A86B] hover:bg-[#008F5C]">
              {saving ? 'Saving…' : 'Save Billing Details'}
            </button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
