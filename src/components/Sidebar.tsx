import { useState } from 'react';
import { FileSpreadsheet, RotateCcw, SearchCheck, X } from 'lucide-react';
import type { ActiveTab, PrismaCounts } from '../types/perio';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  prisma: PrismaCounts;
  extractedCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onResetSession: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  prisma,
  extractedCount,
  mobileOpen,
  onCloseMobile,
  onResetSession,
}: SidebarProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const exclusionEntries = Object.entries(prisma.exclusionBreakdown);

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 overflow-y-auto">
      <div className="p-5">
        <div className="flex items-center justify-between pb-5 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-teal-700 text-white font-semibold text-sm tracking-tight">
              PM
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              PerioMatrix
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-xs font-medium text-slate-500 leading-relaxed">
          Periodontology &amp; Implantology Master&apos;s Thesis Workspace
        </p>

        <nav aria-label="Workspace tabs" className="mt-5 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onSelectTab('triage');
              onCloseMobile();
            }}
            aria-current={activeTab === 'triage' ? 'page' : undefined}
            className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'triage'
                ? 'bg-teal-50 text-teal-900 border border-teal-200'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <SearchCheck
                className={`h-4 w-4 shrink-0 ${
                  activeTab === 'triage' ? 'text-teal-700' : 'text-slate-500'
                }`}
              />
              <span className="truncate">Literature Triage</span>
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {prisma.identified}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectTab('matrix');
              onCloseMobile();
            }}
            aria-current={activeTab === 'matrix' ? 'page' : undefined}
            className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'matrix'
                ? 'bg-teal-50 text-teal-900 border border-teal-200'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <FileSpreadsheet
                className={`h-4 w-4 shrink-0 ${
                  activeTab === 'matrix' ? 'text-teal-700' : 'text-slate-500'
                }`}
              />
              <span className="truncate">Evidence Matrix</span>
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {extractedCount}
            </span>
          </button>
        </nav>

        <div className="mt-7 pt-5 border-t border-slate-200">
          <h2 className="text-xs font-semibold text-slate-900 tracking-tight">
            PRISMA Screening Tracker
          </h2>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <dt className="text-slate-600">Records identified</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {prisma.identified}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <dt className="text-slate-600">Screened</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {prisma.screened}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <dt className="text-emerald-700 font-medium">Included</dt>
              <dd
                data-testid="prisma-included-count"
                className="font-mono font-semibold tabular-nums text-emerald-700"
              >
                {prisma.included}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <dt className="text-amber-700 font-medium">Maybe</dt>
              <dd
                data-testid="prisma-maybe-count"
                className="font-mono font-semibold tabular-nums text-amber-700"
              >
                {prisma.maybe}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <dt className="text-rose-700 font-medium">Excluded</dt>
              <dd
                data-testid="prisma-excluded-count"
                className="font-mono font-semibold tabular-nums text-rose-700"
              >
                {prisma.excluded}
              </dd>
            </div>
            <div className="flex items-center justify-between py-1">
              <dt className="text-slate-500">Pending review</dt>
              <dd className="font-mono tabular-nums text-slate-600">
                {prisma.pending}
              </dd>
            </div>
          </dl>

          {exclusionEntries.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-600 mb-2">
                Exclusion reasons
              </p>
              <ul className="space-y-1.5 text-xs">
                {exclusionEntries.map(([reason, count]) => (
                  <li
                    key={reason}
                    className="flex items-center justify-between gap-2 text-slate-600"
                  >
                    <span className="truncate">{reason}</span>
                    <span className="font-mono tabular-nums text-slate-800 shrink-0">
                      {count}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="p-5 border-t border-slate-200 bg-slate-50/70 space-y-3">
        <div className="text-xs text-slate-600 space-y-1">
          <div className="flex items-center justify-between">
            <span>PubMed E-utilities</span>
            <span className="font-mono text-slate-700">Live API</span>
          </div>
          <div className="flex items-center justify-between">
            <span>OpenAlex Works</span>
            <span className="font-mono text-slate-700">Live API</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Session Storage</span>
            <span className="font-mono text-slate-700">Auto-saved</span>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200/80">
          {!confirmingReset ? (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-rose-700 hover:border-rose-300 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Session
            </button>
          ) : (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 space-y-2">
              <p className="text-[11px] font-medium text-rose-900 leading-snug">
                Clear all screened papers, queries, and extracted matrix rows?
              </p>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetSession();
                    setConfirmingReset(false);
                    onCloseMobile();
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-rose-700 text-white hover:bg-rose-800"
                >
                  Confirm Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-[260px] lg:shrink-0">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
