import React, { useState } from 'react';
import {
  Award,
  Building2,
  CalendarClock,
  CheckSquare,
  GitFork,
  LayoutDashboard,
  MapPin,
  Menu,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { COMPANIES, ROLES } from '../data/mockHrisData';
import { AozoraUnitFilter, CompanyId, MenuKey, PayrollSubTab, UserRole } from '../types/hris';
import { getInitials } from '../utils/formatters';
import logoArata from '../assets/images/logo-arata.png';
import { PAYROLL_SUB_TABS } from './PayrollView';

interface LayoutShellProps {
  activeMenu: MenuKey;
  onSelectMenu: (menu: MenuKey) => void;
  activePayrollTab: PayrollSubTab;
  onSelectPayrollTab: (tab: PayrollSubTab) => void;
  selectedRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  selectedCompany: CompanyId;
  onSelectCompany: (companyId: CompanyId) => void;
  aozoraUnitFilter: AozoraUnitFilter;
  onChangeAozoraUnit: (unit: AozoraUnitFilter) => void;
  pendingApprovalsCount: number;
  children: React.ReactNode;
}

const MENU_ITEMS: {
  key: MenuKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'employees', label: 'Data Karyawan', icon: Users },
  { key: 'org-chart', label: 'Struktur Organisasi', icon: GitFork },
  { key: 'attendance', label: 'Absensi GPS + Swafoto', icon: MapPin },
  { key: 'leave', label: 'Cuti & Izin', icon: CalendarClock },
  { key: 'payroll', label: 'Payroll & Arsitektur', icon: Wallet },
  { key: 'sigap', label: 'Performance SIGAP', icon: Award },
  { key: 'approvals', label: 'Persetujuan', icon: CheckSquare },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeMenu,
  onSelectMenu,
  activePayrollTab,
  onSelectPayrollTab,
  selectedRole,
  onSelectRole,
  selectedCompany,
  onSelectCompany,
  aozoraUnitFilter,
  onChangeAozoraUnit,
  pendingApprovalsCount,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeRoleMeta = ROLES.find((r) => r.role === selectedRole) ?? ROLES[0];
  const activeCompanyMeta = COMPANIES.find((c) => c.id === selectedCompany) ?? COMPANIES[0];
  const activeMenuLabel = MENU_ITEMS.find((m) => m.key === activeMenu)?.label ?? 'Dashboard';
  const activePayrollSubLabel =
    PAYROLL_SUB_TABS.find((t) => t.id === activePayrollTab)?.label ?? 'Payroll Dashboard';

  const handleNavClick = (key: MenuKey) => {
    onSelectMenu(key);
    setMobileMenuOpen(false);
  };

  const handlePayrollSubClick = (tab: PayrollSubTab) => {
    onSelectMenu('payroll');
    onSelectPayrollTab(tab);
    setMobileMenuOpen(false);
  };

  const SidebarContent = (
    <div className="flex h-full flex-col border-r border-white/10 bg-[#0B1F3A] text-white">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#D4AF37]/50 bg-[#071426] p-0.5 shadow-sm">
            <img
              src={logoArata}
              alt="Logo PT Arata Jaya Mandiri"
              className="h-full w-full rounded-[6px] object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold tracking-wide text-white">
                ARATAJAYA
              </span>
              <span className="rounded border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#E5C45D]">
                WIB
              </span>
            </div>
            <div className="truncate text-[11px] text-slate-300/90">
              Enterprise HRIS · Multi-PT
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Tutup menu navigasi"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        className="flex-1 overflow-y-auto px-3 py-5 [scrollbar-color:rgba(212,175,55,0.28)_transparent] [scrollbar-width:thin]"
        aria-label="Menu Utama HRIS"
      >
        <div className="mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          Navigasi Utama
        </div>
        <ul className="space-y-1">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeMenu === item.key;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => handleNavClick(item.key)}
                  className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm transition-all focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                    isActive
                      ? 'border-l-2 border-[#D4AF37] bg-[#132D52] font-semibold text-white shadow-xs'
                      : 'font-medium text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#D4AF37]' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.key === 'approvals' && pendingApprovalsCount > 0 && (
                    <span className="ml-2 rounded-md bg-[#D4AF37]/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#E5C45D]">
                      {pendingApprovalsCount}
                    </span>
                  )}
                  {item.key === 'payroll' && (
                    <span className="ml-2 rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#D4AF37]">
                      9
                    </span>
                  )}
                </button>

                {/* 9 Sub-modul Payroll & Database Architecture */}
                {item.key === 'payroll' && (
                  <ul className="mt-1 ml-4 space-y-0.5 border-l border-white/10 pl-2.5">
                    {PAYROLL_SUB_TABS.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = activeMenu === 'payroll' && activePayrollTab === sub.id;
                      return (
                        <li key={sub.id}>
                          <button
                            type="button"
                            onClick={() => handlePayrollSubClick(sub.id)}
                            className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                              isSubActive
                                ? 'bg-[#D4AF37] font-bold text-[#0B1F3A]'
                                : 'font-medium text-slate-300 hover:bg-white/5 hover:text-white'
                            }`}
                          >
                            <SubIcon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isSubActive ? 'text-[#0B1F3A]' : 'text-slate-400'
                              }`}
                            />
                            <span className="truncate">{sub.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Active Role Summary Footer */}
      <div className="border-t border-white/10 p-3.5">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          {activeRoleMeta.avatarUrl && selectedRole !== 'Employee' ? (
            <img
              src={activeRoleMeta.avatarUrl}
              alt={activeRoleMeta.holderName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-[#D4AF37]/40"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#16355F] text-xs font-semibold text-[#D4AF37]">
              {getInitials(activeRoleMeta.holderName)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-white">
              {activeRoleMeta.holderName}
            </div>
            <div className="truncate text-[11px] text-[#E5C45D]">
              {activeRoleMeta.role} · {activeCompanyMeta.shortName}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#0B1F3A]">
      {/* Fixed Desktop Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-64">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#071426]/65 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Wrapper (offset by fixed sidebar on desktop) */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Clean Enterprise Top Header */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
            {/* Left: Mobile Trigger + Clean Breadcrumb Title */}
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-[#0B1F3A] transition-colors hover:bg-slate-50 lg:hidden"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                  <span className="max-w-[140px] truncate font-medium text-slate-600">
                    {activeCompanyMeta.shortName}
                  </span>
                  <span aria-hidden="true">/</span>
                  <span className="truncate text-slate-500">{activeMenuLabel}</span>
                  {activeMenu === 'payroll' && (
                    <>
                      <span aria-hidden="true">/</span>
                      <span className="truncate font-semibold text-[#0B1F3A]">
                        {activePayrollSubLabel}
                      </span>
                    </>
                  )}
                  <span className="hidden rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 sm:inline-block">
                    WIB
                  </span>
                </div>
                <h1 className="truncate text-base font-bold tracking-tight text-[#0B1F3A] sm:text-lg">
                  {activeMenu === 'payroll' ? activePayrollSubLabel : activeMenuLabel}
                </h1>
              </div>
            </div>

            {/* Right: Company & Role Switchers */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-2xs transition-colors focus-within:border-[#0B1F3A]">
                <Building2 className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <label htmlFor="company-selector" className="sr-only">
                  Pilih Perusahaan
                </label>
                <select
                  id="company-selector"
                  value={selectedCompany}
                  onChange={(e) => onSelectCompany(e.target.value as CompanyId)}
                  className="max-w-[220px] truncate bg-transparent text-xs font-semibold text-[#0B1F3A] focus:outline-none sm:text-[13px]"
                >
                  {COMPANIES.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-[#D4AF37]/50 bg-[#FBF8EE] px-3 py-1.5 shadow-2xs transition-colors focus-within:border-[#B59024]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#B59024]" aria-hidden="true" />
                <label htmlFor="role-selector" className="sr-only">
                  Pilih Peran Pengguna
                </label>
                <select
                  id="role-selector"
                  value={selectedRole}
                  onChange={(e) => onSelectRole(e.target.value as UserRole)}
                  className="bg-transparent text-xs font-semibold text-[#0B1F3A] focus:outline-none sm:text-[13px]"
                >
                  {ROLES.map((r) => (
                    <option key={r.role} value={r.role}>
                      {r.role}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Pemisah Lini Bisnis Khusus PT Aozora Karya Makmur */}
          {selectedCompany === 'AOZORA' && (
            <div className="border-t border-slate-100 bg-slate-50/90 px-5 py-2.5 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-slate-600">
                  Pemisah Lini Bisnis Aozora:
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                  {[
                    { id: 'ALL', label: 'Semua Unit Aozora' },
                    { id: 'MT', label: '1. Bisnis MT (Modern Trade)' },
                    { id: 'LUCK_MILK', label: '2. Bisnis Luck Milk' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onChangeAozoraUnit(tab.id as AozoraUnitFilter)}
                      className={`rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                        aozoraUnitFilter === tab.id
                          ? tab.id === 'LUCK_MILK'
                            ? 'bg-[#D4AF37] text-[#0B1F3A]'
                            : 'bg-[#0B1F3A] text-white'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Full-Width Main Viewport */}
        <main className="flex-1 px-5 py-6 sm:px-8 sm:py-7">
          <div className="mx-auto w-full max-w-[1480px]">{children}</div>
        </main>
      </div>
    </div>
  );
};
