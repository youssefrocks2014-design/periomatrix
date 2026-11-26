import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { LiteratureTriageTab } from './components/LiteratureTriageTab';
import { EvidenceMatrixTab } from './components/EvidenceMatrixTab';
import {
  SAMPLE_DATASET_RESEARCH_QUESTION,
  SAMPLE_EVIDENCE_ENTRIES,
  SAMPLE_SYNTHESIS_REPORT,
} from './data/samplePerioData';
import type {
  ActiveTab,
  EvidenceEntry,
  ExclusionReason,
  LiteratureRecord,
  PicoBreakdown,
  StudyDesignFilter,
  SynthesisReport,
  TriageStatus,
} from './types/perio';
import { computePrismaCounts, normalizeEvidenceEntry } from './utils/perioLogic';

const STORAGE_KEY = 'periomatrix_session_v1';

interface PersistedSession {
  activeTab: ActiveTab;
  picoQuestion: string;
  selectedDesigns: StudyDesignFilter[];
  yearFrom: number;
  yearTo: number;
  pubmedQuery: string;
  openAlexKeywords: string;
  picoBreakdown: PicoBreakdown | null;
  literatureRecords: LiteratureRecord[];
  evidenceEntries: EvidenceEntry[];
  synthesisReport: SynthesisReport | null;
}

const DEFAULT_DESIGNS: StudyDesignFilter[] = [
  'Systematic Review / Meta-Analysis',
  'RCT',
];

function getDefaultSession(): PersistedSession {
  return {
    activeTab: 'triage',
    picoQuestion: SAMPLE_DATASET_RESEARCH_QUESTION,
    selectedDesigns: DEFAULT_DESIGNS,
    yearFrom: 2015,
    yearTo: 2026,
    pubmedQuery: '',
    openAlexKeywords: '',
    picoBreakdown: null,
    literatureRecords: [],
    evidenceEntries: [],
    synthesisReport: null,
  };
}

function loadPersistedSession(): PersistedSession {
  const defaults = getDefaultSession();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    const validDesigns = Array.isArray(parsed.selectedDesigns)
      ? parsed.selectedDesigns.filter(
          (d): d is StudyDesignFilter =>
            d === 'Systematic Review / Meta-Analysis' ||
            d === 'RCT' ||
            d === 'Cohort / Case-Control'
        )
      : defaults.selectedDesigns;

    const normalizedEntries = Array.isArray(parsed.evidenceEntries)
      ? parsed.evidenceEntries.map((entry, idx) =>
          normalizeEvidenceEntry(entry, `saved-${idx}`)
        )
      : [];

    return {
      activeTab: parsed.activeTab === 'matrix' ? 'matrix' : 'triage',
      picoQuestion:
        typeof parsed.picoQuestion === 'string'
          ? parsed.picoQuestion
          : defaults.picoQuestion,
      selectedDesigns: validDesigns.length > 0 ? validDesigns : defaults.selectedDesigns,
      yearFrom: Number(parsed.yearFrom) || defaults.yearFrom,
      yearTo: Number(parsed.yearTo) || defaults.yearTo,
      pubmedQuery: typeof parsed.pubmedQuery === 'string' ? parsed.pubmedQuery : '',
      openAlexKeywords:
        typeof parsed.openAlexKeywords === 'string' ? parsed.openAlexKeywords : '',
      picoBreakdown: parsed.picoBreakdown || null,
      literatureRecords: Array.isArray(parsed.literatureRecords)
        ? parsed.literatureRecords
        : [],
      evidenceEntries: normalizedEntries,
      synthesisReport: parsed.synthesisReport || null,
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [initial] = useState<PersistedSession>(() => loadPersistedSession());

  const [activeTab, setActiveTab] = useState<ActiveTab>(initial.activeTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Tab 1 state: Literature Triage
  const [picoQuestion, setPicoQuestion] = useState(initial.picoQuestion);
  const [selectedDesigns, setSelectedDesigns] = useState<StudyDesignFilter[]>(
    initial.selectedDesigns
  );
  const [yearFrom, setYearFrom] = useState<number>(initial.yearFrom);
  const [yearTo, setYearTo] = useState<number>(initial.yearTo);
  const [pubmedQuery, setPubmedQuery] = useState(initial.pubmedQuery);
  const [openAlexKeywords, setOpenAlexKeywords] = useState(
    initial.openAlexKeywords
  );
  const [picoBreakdown, setPicoBreakdown] = useState<PicoBreakdown | null>(
    initial.picoBreakdown
  );
  const [literatureRecords, setLiteratureRecords] = useState<LiteratureRecord[]>(
    initial.literatureRecords
  );

  // Tab 2 state: Evidence Matrix & Synthesis
  const [evidenceEntries, setEvidenceEntries] = useState<EvidenceEntry[]>(
    initial.evidenceEntries
  );
  const [synthesisReport, setSynthesisReport] = useState<SynthesisReport | null>(
    initial.synthesisReport
  );

  // API configuration health state
  const [geminiMissing, setGeminiMissing] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { geminiConfigured?: boolean }) => {
        if (active && data.geminiConfigured === false) {
          setGeminiMissing(true);
        }
      })
      .catch(() => {
        // Ignore transient health check failure
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-save session state to browser localStorage
  useEffect(() => {
    try {
      const payload: PersistedSession = {
        activeTab,
        picoQuestion,
        selectedDesigns,
        yearFrom,
        yearTo,
        pubmedQuery,
        openAlexKeywords,
        picoBreakdown,
        literatureRecords,
        evidenceEntries,
        synthesisReport,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    activeTab,
    picoQuestion,
    selectedDesigns,
    yearFrom,
    yearTo,
    pubmedQuery,
    openAlexKeywords,
    picoBreakdown,
    literatureRecords,
    evidenceEntries,
    synthesisReport,
  ]);

  const prisma = useMemo(
    () => computePrismaCounts(literatureRecords),
    [literatureRecords]
  );

  const handleToggleDesign = (design: StudyDesignFilter) => {
    setSelectedDesigns((prev) =>
      prev.includes(design)
        ? prev.filter((item) => item !== design)
        : [...prev, design]
    );
  };

  const handleUpdateTriage = (
    id: string,
    status: TriageStatus,
    reason?: ExclusionReason
  ) => {
    setLiteratureRecords((prev) =>
      prev.map((rec) =>
        rec.id === id
          ? {
              ...rec,
              triageStatus: status,
              exclusionReason: status === 'excluded' ? reason : undefined,
            }
          : rec
      )
    );
  };

  const handleLoadSampleDataset = () => {
    setEvidenceEntries(SAMPLE_EVIDENCE_ENTRIES);
    setSynthesisReport(SAMPLE_SYNTHESIS_REPORT);
    setActiveTab('matrix');
  };

  const handleAddEvidenceEntry = (entry: EvidenceEntry) => {
    setEvidenceEntries((prev) => [...prev, entry]);
  };

  const handleRemoveEvidenceEntry = (id: string) => {
    setEvidenceEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearEvidenceEntries = () => {
    setEvidenceEntries([]);
    setSynthesisReport(null);
  };

  const handleResetSession = () => {
    const defaults = getDefaultSession();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setActiveTab(defaults.activeTab);
    setPicoQuestion(defaults.picoQuestion);
    setSelectedDesigns(defaults.selectedDesigns);
    setYearFrom(defaults.yearFrom);
    setYearTo(defaults.yearTo);
    setPubmedQuery(defaults.pubmedQuery);
    setOpenAlexKeywords(defaults.openAlexKeywords);
    setPicoBreakdown(defaults.picoBreakdown);
    setLiteratureRecords(defaults.literatureRecords);
    setEvidenceEntries(defaults.evidenceEntries);
    setSynthesisReport(defaults.synthesisReport);
    setSessionVersion((v) => v + 1);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        prisma={prisma}
        extractedCount={evidenceEntries.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onResetSession={handleResetSession}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          includedCount={prisma.included}
          extractedCount={evidenceEntries.length}
          onSwitchTab={setActiveTab}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {geminiMissing && !bannerDismissed && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    GEMINI_API_KEY is not configured on the server
                  </p>
                  <p className="text-amber-900 mt-0.5 leading-relaxed">
                    Configure <code className="font-mono">GEMINI_API_KEY</code> in Settings &gt; Secrets (or your server <code className="font-mono">.env</code> file) to enable MeSH translation, relevance scoring, and PDF extraction.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss API key warning"
                className="rounded-md p-1 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeTab === 'triage' ? (
            <LiteratureTriageTab
              key={`triage-${sessionVersion}`}
              picoQuestion={picoQuestion}
              onChangePicoQuestion={setPicoQuestion}
              selectedDesigns={selectedDesigns}
              onToggleDesign={handleToggleDesign}
              yearFrom={yearFrom}
              yearTo={yearTo}
              onChangeYearFrom={setYearFrom}
              onChangeYearTo={setYearTo}
              pubmedQuery={pubmedQuery}
              onChangePubmedQuery={setPubmedQuery}
              openAlexKeywords={openAlexKeywords}
              onChangeOpenAlexKeywords={setOpenAlexKeywords}
              picoBreakdown={picoBreakdown}
              onChangePicoBreakdown={setPicoBreakdown}
              records={literatureRecords}
              onSetRecords={setLiteratureRecords}
              onUpdateTriage={handleUpdateTriage}
              prisma={prisma}
            />
          ) : (
            <EvidenceMatrixTab
              key={`matrix-${sessionVersion}`}
              entries={evidenceEntries}
              onAddEntry={handleAddEvidenceEntry}
              onRemoveEntry={handleRemoveEvidenceEntry}
              onClearEntries={handleClearEvidenceEntries}
              onLoadSampleDataset={handleLoadSampleDataset}
              synthesis={synthesisReport}
              onSetSynthesis={setSynthesisReport}
              researchContext={picoQuestion}
              literatureRecords={literatureRecords}
            />
          )}
        </main>
      </div>
    </div>
  );
}
