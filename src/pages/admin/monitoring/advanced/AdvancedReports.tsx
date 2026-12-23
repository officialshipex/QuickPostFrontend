import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, CalendarDays, ListChecks, Phone, RefreshCw, ShieldOff, Users } from 'lucide-react';
import type { ReportView, StaffOption } from './types';
import { LiveTickContext, useLiveTick, useReportState } from './hooks';
import { FilterBar } from './FilterBar';
import { OverviewTab, type Drill } from './OverviewTab';
import { CallsTab } from './CallsTab';
import { GapsTab } from './GapsTab';
import { EmployeesTab } from './EmployeesTab';
import { AttendanceTab } from './AttendanceTab';
import { reportsApi } from './api';
import { focusRing } from './theme';
import { useAdminTab } from '../../../../context/AdminUserContext';
import type { ToastType } from '../../../../hooks/useToast';

/* Employee Monitoring → Advanced reports. The owner only (like the rest of Employee Monitoring; the backend
   refuses employees). Live data from backend monitoring/employee/employeeReports.*: refreshes every minute
   while the range includes today. Everything (range, people, team, source, compare, tab, calls filters) is in the URL. */

const VIEWS: { id: ReportView; label: string; icon: typeof Phone }[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'calls', label: 'Calls report', icon: Phone },
  { id: 'gaps', label: 'Not connected & gaps', icon: ListChecks },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'attendance', label: 'Login & attendance', icon: CalendarDays },
];

export function AdvancedReports({ showToast }: { showToast: (type: ToastType, text: string) => void }) {
  const { isEmployee, employeeRightsLoaded } = useAdminTab();
  const isOwner = !isEmployee;
  const allowed = isOwner;

  const { filters, query, view, sp, patch, reset, dirty, today } = useReportState();
  const onSample = useCallback(() => {}, []);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const live = filters.to === today;
  const tick = useLiveTick(allowed && live);

  useEffect(() => {
    if (!allowed) return;
    reportsApi.staff().then(setStaff).catch(() => setStaff([]));
  }, [allowed]);

  const drill: Drill = useCallback((v, extra = {}) => {
    patch({ r_tab: v, c_status: null, c_min: null, c_max: null, c_q: null, c_grp: null, c_sort: null, c_page: null, ...extra });
    document.getElementById('adv-reports-top')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [patch]);

  if (isEmployee && !employeeRightsLoaded) return <div className="flex-1" />;
  if (!allowed) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-20 px-6">
        <span className="w-14 h-14 rounded-2xl bg-[#F1F5F9] text-[#475569] flex items-center justify-center"><ShieldOff className="w-7 h-7" /></span>
        <p className="text-[12px] font-bold tracking-wide text-[#94A3B8]">403</p>
        <h2 className="text-[16px] font-extrabold text-[#0F172A]">You don't have access to Advanced reports</h2>
        <p className="text-[13px] text-[#64748B] max-w-[420px]">Only the owner can see these reports.</p>
      </div>
    );
  }

  const singleDay = filters.from === filters.to;
  const notify = (msg: string, ok = true) => showToast(ok ? 'success' : 'error', msg);

  return (
    <LiveTickContext.Provider value={tick}>
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#F8FAFC]">
      <span id="adv-reports-top" />
      <FilterBar f={filters} patch={patch} reset={reset} dirty={dirty} staff={staff} today={today} />

      <div className="px-3 md:px-6 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav role="tablist" aria-label="Report" className="flex gap-1 items-center bg-white border border-[#E2E8F0] rounded-full p-1 overflow-x-auto max-w-full">
            {VIEWS.map(v => (
              <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => patch({ r_tab: v.id === 'overview' ? null : v.id })}
                className={`relative px-3.5 py-1.5 text-[12.5px] font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${focusRing} ${view === v.id ? 'text-[#00875A]' : 'text-[#64748B] hover:text-[#0F172A]'}`}>
                {view === v.id && <motion.span layoutId="adv-tab" className="absolute inset-0 rounded-full bg-[#E6F9F2] border border-[#B9EFDB]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <v.icon className="w-3.5 h-3.5 relative" /><span className="relative">{v.label}</span>
              </button>
            ))}
          </nav>
          {live && (
            <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-[12px] font-semibold text-[#15803D]" title="This range includes today: the numbers refresh every minute.">
              <RefreshCw className="w-3.5 h-3.5" />Live · updates every minute
            </span>
          )}
        </div>

        {view === 'overview' && <OverviewTab query={query} compare={filters.compare} singleDay={singleDay} drill={drill} onSample={onSample} />}
        {view === 'calls' && <CallsTab query={query} sp={sp} patch={patch} isOwner={isOwner} onSample={onSample} />}
        {view === 'gaps' && <GapsTab query={query} staff={staff} onSample={onSample} notify={notify} />}
        {view === 'employees' && <EmployeesTab query={query} drill={drill} onSample={onSample} singleDay={singleDay} />}
        {view === 'attendance' && <AttendanceTab query={query} onSample={onSample} />}
      </div>
    </div>
    </LiveTickContext.Provider>
  );
}
