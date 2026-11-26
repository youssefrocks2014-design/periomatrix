import { Menu } from 'lucide-react';
import type { ActiveTab } from '../types/perio';

interface TopBarProps {
  activeTab: ActiveTab;
  onOpenMobileMenu: () => void;
  includedCount: number;
  extractedCount: number;
  onSwitchTab: (tab: ActiveTab) => void;
}

export function TopBar({
  activeTab,
  onOpenMobileMenu,
  includedCount,
  extractedCount,
  onSwitchTab,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline font-semibold text-slate-900 whitespace-nowrap shrink-0">
            PerioMatrix
          </span>
          <span className="hidden sm:inline text-slate-400" aria-hidden="true">
            /
          </span>
          <h1 className="font-medium text-slate-800 truncate">
            {activeTab === 'triage'
              ? 'Literature Triage (PubMed + OpenAlex)'
              : 'PDF Extraction & Evidence Matrix'}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {activeTab === 'triage' ? (
          <button
            type="button"
            onClick={() => onSwitchTab('matrix')}
            className="px-3 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">Matrix ({extractedCount})</span>
            <span className="hidden sm:inline">
              Go to Evidence Matrix ({extractedCount} · {includedCount} included)
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSwitchTab('triage')}
            className="px-3 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">Triage ({includedCount})</span>
            <span className="hidden sm:inline">
              Back to Literature Triage ({includedCount} included)
            </span>
          </button>
        )}
      </div>
    </header>
  );
}
