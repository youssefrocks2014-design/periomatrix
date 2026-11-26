import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  HelpCircle,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  ExclusionReason,
  LiteratureRecord,
  PicoBreakdown,
  PrismaCounts,
  StudyDesignFilter,
  TriageStatus,
} from '../types/perio';

const STUDY_DESIGNS: StudyDesignFilter[] = [
  'Systematic Review / Meta-Analysis',
  'RCT',
  'Cohort / Case-Control',
];

const EXCLUSION_REASONS: ExclusionReason[] = [
  'Wrong population/condition',
  'Wrong study design',
  'Wrong intervention/comparator',
  'Insufficient follow-up',
  'In vitro / animal only',
  'Wrong outcome',
  'Duplicate',
  'Full text unavailable',
];

const PICO_PRESETS = [
  {
    label: 'L-PRF vs. CTG (Gingival Recession)',
    question:
      'In patients with Cairo RT1 / Miller Class I or II gingival recession defects, does Coronally Advanced Flap with Leukocyte- and Platelet-Rich Fibrin (L-PRF) compared to Connective Tissue Graft (CTG) achieve comparable root coverage and keratinized tissue width?',
  },
  {
    label: 'Zirconia vs. Titanium Implants (MBL)',
    question:
      'In partially edentulous patients receiving dental implants, how do zirconia ceramic implants compare to titanium implants regarding marginal bone loss (MBL) and peri-implantitis incidence over at least 12 months?',
  },
  {
    label: 'Systemic Antibiotics in Stage III/IV Grade C',
    question:
      'In patients with Stage III or IV Grade C periodontitis, does adjunctive amoxicillin plus metronidazole alongside subgingival instrumentation compared to instrumentation alone improve CAL gain and PPD reduction?',
  },
];

interface LiteratureTriageTabProps {
  picoQuestion: string;
  onChangePicoQuestion: (val: string) => void;
  selectedDesigns: StudyDesignFilter[];
  onToggleDesign: (design: StudyDesignFilter) => void;
  yearFrom: number;
  yearTo: number;
  onChangeYearFrom: (val: number) => void;
  onChangeYearTo: (val: number) => void;
  pubmedQuery: string;
  onChangePubmedQuery: (val: string) => void;
  openAlexKeywords: string;
  onChangeOpenAlexKeywords: (val: string) => void;
  picoBreakdown: PicoBreakdown | null;
  onChangePicoBreakdown: (val: PicoBreakdown | null) => void;
  records: LiteratureRecord[];
  onSetRecords: (records: LiteratureRecord[]) => void;
  onUpdateTriage: (
    id: string,
    status: TriageStatus,
    reason?: ExclusionReason
  ) => void;
  prisma: PrismaCounts;
}

export function LiteratureTriageTab({
  picoQuestion,
  onChangePicoQuestion,
  selectedDesigns,
  onToggleDesign,
  yearFrom,
  yearTo,
  onChangeYearFrom,
  onChangeYearTo,
  pubmedQuery,
  onChangePubmedQuery,
  openAlexKeywords,
  onChangeOpenAlexKeywords,
  picoBreakdown,
  onChangePicoBreakdown,
  records,
  onSetRecords,
  onUpdateTriage,
  prisma,
}: LiteratureTriageTabProps) {
  const [generatingQuery, setGeneratingQuery] = useState(false);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [apiTotals, setApiTotals] = useState<{
    pubmed: number;
    openAlex: number;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | TriageStatus>('all');
  const [keywordFilter, setKeywordFilter] = useState('');
  const [expandedAbstracts, setExpandedAbstracts] = useState<Record<string, boolean>>({});
  const [excludingId, setExcludingId] = useState<string | null>(null);
  const [pendingReason, setPendingReason] = useState<ExclusionReason>(
    'Wrong intervention/comparator'
  );

  // Tracks the last clinical input that was translated so changing PICO/PECO/title
  // automatically regenerates the PubMed MeSH/Boolean string & OpenAlex keywords.
  const lastTranslatedRef = useRef<string>(
    pubmedQuery.trim() ? picoQuestion.trim() : ''
  );
  const queryRequestSeqRef = useRef(0);
  const inFlightQueryRef = useRef<{
    question: string;
    promise: Promise<{ query: string; openAlexKeywords: string }>;
  } | null>(null);

  const requestMeshQuery = (
    targetQuestion = picoQuestion
  ): Promise<{ query: string; openAlexKeywords: string }> => {
    const trimmedTarget = targetQuestion.trim();
    if (
      inFlightQueryRef.current &&
      inFlightQueryRef.current.question === trimmedTarget
    ) {
      return inFlightQueryRef.current.promise;
    }

    const seq = ++queryRequestSeqRef.current;
    const promise = (async () => {
      try {
        const res = await fetch('/api/pubmed-query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            picoQuestion: trimmedTarget,
            studyDesigns: selectedDesigns,
            yearFrom,
            yearTo,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to generate PubMed query.');
        }
        if (seq === queryRequestSeqRef.current) {
          onChangePubmedQuery(data.query);
          onChangeOpenAlexKeywords(data.openAlexKeywords || '');
          onChangePicoBreakdown(data.picoBreakdown || null);
          lastTranslatedRef.current = trimmedTarget;
        }
        return {
          query: data.query as string,
          openAlexKeywords: (data.openAlexKeywords as string) || '',
        };
      } finally {
        if (inFlightQueryRef.current?.question === trimmedTarget) {
          inFlightQueryRef.current = null;
        }
      }
    })();

    inFlightQueryRef.current = { question: trimmedTarget, promise };
    return promise;
  };

  const handleGenerateQuery = async (overrideQuestion?: string) => {
    const target = (overrideQuestion ?? picoQuestion).trim();
    if (!target) {
      setErrorMsg('Please enter a PICO, PECO, or research title first.');
      return;
    }
    setErrorMsg(null);
    setGeneratingQuery(true);
    try {
      await requestMeshQuery(target);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate search string.'
      );
    } finally {
      setGeneratingQuery(false);
    }
  };

  const handleAutoTranslateOnBlur = async () => {
    const trimmed = picoQuestion.trim();
    if (
      trimmed.length >= 8 &&
      trimmed !== lastTranslatedRef.current &&
      !searching
    ) {
      setErrorMsg(null);
      setGeneratingQuery(true);
      try {
        await requestMeshQuery(trimmed);
      } catch {
        // Keep silent on blur auto-translate failure; explicit button/Fetch surfaces errors.
      } finally {
        setGeneratingQuery(false);
      }
    }
  };

  const handleFetchLiterature = async () => {
    const trimmedQuestion = picoQuestion.trim();
    if (!pubmedQuery.trim() && !trimmedQuestion) {
      setErrorMsg(
        'Enter a PICO/PECO question, title, or a PubMed MeSH/Boolean search string before fetching results.'
      );
      return;
    }
    setErrorMsg(null);
    setWarnings([]);
    setSearching(true);
    try {
      let queryToRun = pubmedQuery.trim();
      let oaKeywordsToRun = openAlexKeywords.trim();

      // Automatically translate if query is empty OR the user changed their PICO/PECO/title since last translation
      if (
        trimmedQuestion &&
        (!queryToRun || trimmedQuestion !== lastTranslatedRef.current)
      ) {
        const generated = await requestMeshQuery(trimmedQuestion);
        queryToRun = generated.query;
        oaKeywordsToRun = generated.openAlexKeywords;
      }

      const res = await fetch('/api/literature-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryToRun,
          openAlexKeywords: oaKeywordsToRun,
          picoQuestion: trimmedQuestion,
          studyDesigns: selectedDesigns,
          yearFrom,
          yearTo,
          maxResults: 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch PubMed and OpenAlex records.');
      }

      let fetchedRecords: LiteratureRecord[] = data.records || [];
      let oaTotal: number = data.openAlexTotal ?? 0;
      const nextWarnings: string[] = [...(data.warnings || [])];

      // If server IP hit OpenAlex anonymous rate limit, try browser-side OpenAlex CORS request
      if (data.openAlexRateLimited && data.openAlexQueryUsed) {
        try {
          const oaUrl = new URL('https://api.openalex.org/works');
          oaUrl.searchParams.set('search', data.openAlexQueryUsed);
          oaUrl.searchParams.set(
            'filter',
            `publication_year:${yearFrom}-${yearTo},type:article|review`
          );
          oaUrl.searchParams.set('per-page', '8');
          const oaRes = await fetch(oaUrl.toString());
          if (oaRes.ok) {
            const oaJson = await oaRes.json();
            oaTotal = oaJson?.meta?.count ?? oaTotal;
            const oaWorks = (oaJson?.results || []) as Array<{
              id?: string;
              doi?: string | null;
              title?: string | null;
              display_name?: string | null;
              publication_year?: number | null;
              cited_by_count?: number;
              primary_location?: { source?: { display_name?: string | null } | null } | null;
              best_oa_location?: { pdf_url?: string | null; landing_page_url?: string | null } | null;
              open_access?: { oa_url?: string | null } | null;
              authorships?: Array<{ author?: { display_name?: string | null } | null }>;
            }>;

            const existingDois = new Set(
              fetchedRecords
                .map((r) => r.doi?.toLowerCase())
                .filter((d): d is string => Boolean(d))
            );

            for (const work of oaWorks) {
              const title = (work.title || work.display_name || '').trim();
              if (!title) continue;
              const cleanDoi = work.doi
                ? work.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase()
                : null;
              const oaLink =
                work.best_oa_location?.pdf_url ||
                work.best_oa_location?.landing_page_url ||
                work.open_access?.oa_url ||
                null;

              if (cleanDoi && existingDois.has(cleanDoi)) {
                fetchedRecords = fetchedRecords.map((rec) =>
                  rec.doi?.toLowerCase() === cleanDoi
                    ? {
                        ...rec,
                        openAccessUrl: rec.openAccessUrl || oaLink,
                        source: 'PubMed + OpenAlex',
                      }
                    : rec
                );
              } else {
                fetchedRecords.push({
                  id: `oa:${work.id || title.slice(0, 16)}`,
                  openAlexId: work.id?.replace('https://openalex.org/', ''),
                  title,
                  authors: (work.authorships || [])
                    .map((a) => a.author?.display_name?.trim())
                    .filter((n): n is string => Boolean(n)),
                  year: work.publication_year ?? null,
                  journal:
                    work.primary_location?.source?.display_name?.trim() ||
                    'Journal Not Specified',
                  doi: cleanDoi,
                  abstract: '',
                  openAccessUrl: oaLink,
                  source: 'OpenAlex',
                  relevanceLabel: 'Moderate Relevance',
                  relevanceReason: 'Retrieved from OpenAlex Works search.',
                  detectedDesign: 'Clinical Study',
                  triageStatus: 'pending',
                  citationCount: work.cited_by_count,
                });
              }
            }
          } else {
            nextWarnings.push(
              'OpenAlex public rate limit reached; showing PubMed results with PMC Open Access links where available.'
            );
          }
        } catch {
          nextWarnings.push(
            'OpenAlex public rate limit reached; showing PubMed results with PMC Open Access links where available.'
          );
        }
      }

      onSetRecords(fetchedRecords);
      setApiTotals({
        pubmed: data.pubmedTotal ?? 0,
        openAlex: oaTotal,
      });
      setWarnings(nextWarnings);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Literature search failed.'
      );
    } finally {
      setSearching(false);
    }
  };

  const filteredRecords = records.filter((rec) => {
    if (statusFilter !== 'all' && rec.triageStatus !== statusFilter) return false;
    if (keywordFilter.trim()) {
      const q = keywordFilter.toLowerCase();
      const hay = `${rec.title} ${rec.authors.join(' ')} ${rec.journal} ${
        rec.doi || ''
      }`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const getRelevanceTone = (label: LiteratureRecord['relevanceLabel']) => {
    switch (label) {
      case 'High Relevance':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'Moderate Relevance':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Low Relevance':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      default:
        return 'bg-slate-50 text-slate-600 border-slate-200';
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: PICO / PECO Query Builder */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              PICO / PECO Search Strategy Builder
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Enter a PICO/PECO question or paper title to automatically translate into an editable PubMed MeSH/Boolean string and OpenAlex keywords.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {PICO_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  onChangePicoQuestion(preset.question);
                  setErrorMsg(null);
                  void handleGenerateQuery(preset.question);
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div>
              <label
                htmlFor="pico-question-input"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                PICO / PECO Research Question or Title
              </label>
              <textarea
                id="pico-question-input"
                rows={3}
                value={picoQuestion}
                onChange={(e) => onChangePicoQuestion(e.target.value)}
                onBlur={() => void handleAutoTranslateOnBlur()}
                placeholder="e.g., In patients with Miller Class I/II gingival recession, does L-PRF compared to CTG improve root coverage and keratinized tissue width? (Or enter a thesis/article title)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Study Design Filters
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {STUDY_DESIGNS.map((design) => {
                    const active = selectedDesigns.includes(design);
                    return (
                      <button
                        key={design}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleDesign(design)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {design}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div>
                  <label
                    htmlFor="year-from"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    From Year
                  </label>
                  <input
                    id="year-from"
                    type="number"
                    min={1970}
                    max={2026}
                    value={yearFrom}
                    onChange={(e) =>
                      onChangeYearFrom(Number(e.target.value) || 2015)
                    }
                    className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="year-to"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    To Year
                  </label>
                  <input
                    id="year-to"
                    type="number"
                    min={1970}
                    max={2026}
                    value={yearTo}
                    onChange={(e) =>
                      onChangeYearTo(Number(e.target.value) || 2026)
                    }
                    className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
              </div>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleGenerateQuery()}
                disabled={generatingQuery || searching}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {generatingQuery ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {generatingQuery ? 'Generating MeSH Query...' : 'Generate MeSH Query'}
              </button>

              <button
                type="button"
                onClick={() => void handleFetchLiterature()}
                disabled={searching}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {searching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                {searching
                  ? 'Fetching PubMed & OpenAlex...'
                  : 'Fetch PubMed & OpenAlex'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between space-y-3.5">
            <div>
              <label
                htmlFor="pubmed-query-editor"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Editable PubMed MeSH / Boolean Search String
              </label>
              <textarea
                id="pubmed-query-editor"
                rows={4}
                value={pubmedQuery}
                onChange={(e) => onChangePubmedQuery(e.target.value)}
                placeholder='Automatically generated from your PICO/PECO/Title, or paste a custom PubMed Boolean string with [Mesh] and [tiab] tags...'
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="openalex-keywords-editor"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                OpenAlex Filter Keywords
              </label>
              <input
                id="openalex-keywords-editor"
                type="text"
                value={openAlexKeywords}
                onChange={(e) => onChangeOpenAlexKeywords(e.target.value)}
                placeholder="e.g., gingival recession platelet-rich fibrin connective tissue graft"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            {picoBreakdown && (
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <p className="text-xs font-semibold text-slate-800 mb-2">
                  Structured PICO / PECO Decomposition
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <dt className="text-slate-500 font-medium">Population</dt>
                    <dd className="text-slate-800 mt-0.5">{picoBreakdown.population}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-medium">
                      Intervention / Exposure
                    </dt>
                    <dd className="text-slate-800 mt-0.5">
                      {picoBreakdown.interventionOrExposure}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-medium">Comparison</dt>
                    <dd className="text-slate-800 mt-0.5">{picoBreakdown.comparison}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-medium">Outcome</dt>
                    <dd className="text-slate-800 mt-0.5">{picoBreakdown.outcome}</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {warnings.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              {warnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Triage Results */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg w-fit">
            {(
              [
                ['all', `All (${prisma.identified})`],
                ['pending', `Pending (${prisma.pending})`],
                ['included', `Included (${prisma.included})`],
                ['maybe', `Maybe (${prisma.maybe})`],
                ['excluded', `Excluded (${prisma.excluded})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {apiTotals && (
              <div className="flex items-center gap-2 text-xs text-slate-600 font-mono tabular-nums">
                <span>PubMed hits: {apiTotals.pubmed.toLocaleString()}</span>
                <span aria-hidden="true">·</span>
                <span>OpenAlex hits: {apiTotals.openAlex.toLocaleString()}</span>
              </div>
            )}
            <div className="relative">
              <Filter className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Filter fetched papers"
                value={keywordFilter}
                onChange={(e) => setKeywordFilter(e.target.value)}
                placeholder="Filter title, author, journal..."
                className="w-60 rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {searching ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading search results">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse space-y-3"
              >
                <div className="h-4 bg-slate-200 rounded w-3/4" />
                <div className="h-3 bg-slate-100 rounded w-1/2" />
                <div className="h-3 bg-slate-100 rounded w-5/6" />
              </div>
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900">
              {records.length === 0
                ? 'No PubMed or OpenAlex records loaded yet'
                : 'No records match the current filter'}
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              {records.length === 0
                ? 'Select a PICO/PECO preset or type your thesis question or title above, then fetch live records from PubMed E-utilities and OpenAlex.'
                : 'Switch the screening status filter or clear the keyword search box to view remaining papers.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3" data-testid="literature-results-list">
            {filteredRecords.map((rec) => {
              const isExpanded = Boolean(expandedAbstracts[rec.id]);
              const isExcluding = excludingId === rec.id;
              const authorDisplay =
                rec.authors.length > 3
                  ? `${rec.authors.slice(0, 3).join(', ')} et al.`
                  : rec.authors.join(', ') || 'Authors not listed';

              return (
                <article
                  key={rec.id}
                  className={`bg-white border rounded-xl p-5 transition-colors ${
                    rec.triageStatus === 'included'
                      ? 'border-emerald-300 bg-emerald-50/20'
                      : rec.triageStatus === 'maybe'
                      ? 'border-amber-300 bg-amber-50/20'
                      : rec.triageStatus === 'excluded'
                      ? 'border-slate-200 bg-slate-50/70 opacity-85'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${getRelevanceTone(
                            rec.relevanceLabel
                          )}`}
                        >
                          <span>{rec.relevanceLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{rec.detectedDesign}</span>
                        </span>

                        {rec.triageStatus === 'included' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
                            <Check className="h-3 w-3" />
                            Included
                          </span>
                        )}

                        {rec.triageStatus === 'maybe' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap">
                            <HelpCircle className="h-3 w-3" />
                            Maybe (Full-Text Check)
                          </span>
                        )}

                        {rec.triageStatus === 'excluded' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 whitespace-nowrap">
                            <XCircle className="h-3 w-3" />
                            Excluded: {rec.exclusionReason || 'Unspecified'}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                        {rec.doi ? (
                          <a
                            href={`https://doi.org/${rec.doi}`}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:text-teal-700 hover:underline"
                          >
                            {rec.title}
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 inline ml-1.5 -mt-0.5" />
                          </a>
                        ) : (
                          rec.title
                        )}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                        <span>{authorDisplay}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {rec.year ?? 'Year n.d.'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">
                          {rec.journal}
                        </span>
                        {rec.doi && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-500">
                              DOI: {rec.doi}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">{rec.source}</span>
                        {rec.openAccessUrl && (
                          <>
                            <span aria-hidden="true">·</span>
                            <a
                              href={rec.openAccessUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                            >
                              Open Access Full Text
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        <span className="font-medium text-slate-700">
                          Triage note:
                        </span>{' '}
                        {rec.relevanceReason}
                      </p>

                      {rec.abstract && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedAbstracts((prev) => ({
                                ...prev,
                                [rec.id]: !isExpanded,
                              }))
                            }
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            {isExpanded ? (
                              <>
                                Hide abstract <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Show abstract <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                          {isExpanded && (
                            <p className="mt-2 text-xs leading-relaxed text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                              {rec.abstract}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-2 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setExcludingId(null);
                            onUpdateTriage(rec.id, 'included');
                          }}
                          aria-pressed={rec.triageStatus === 'included'}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                            rec.triageStatus === 'included'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Include
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setExcludingId(null);
                            onUpdateTriage(rec.id, 'maybe');
                          }}
                          aria-pressed={rec.triageStatus === 'maybe'}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                            rec.triageStatus === 'maybe'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
                          }`}
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          Maybe
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (isExcluding) {
                              setExcludingId(null);
                            } else {
                              setExcludingId(rec.id);
                              setPendingReason(
                                rec.exclusionReason || 'Wrong intervention/comparator'
                              );
                            }
                          }}
                          aria-pressed={rec.triageStatus === 'excluded'}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                            rec.triageStatus === 'excluded'
                              ? 'bg-rose-700 text-white border-rose-700'
                              : 'bg-white text-rose-800 border-rose-300 hover:bg-rose-50'
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Exclude
                        </button>

                        {rec.triageStatus !== 'pending' && (
                          <button
                            type="button"
                            onClick={() => {
                              setExcludingId(null);
                              onUpdateTriage(rec.id, 'pending');
                            }}
                            aria-label={`Reset triage for ${rec.title}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {isExcluding && (
                        <div className="mt-1 w-full lg:w-64 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 space-y-2">
                          <label
                            htmlFor={`reason-${rec.id}`}
                            className="block text-xs font-semibold text-rose-900"
                          >
                            PRISMA Exclusion Reason
                          </label>
                          <select
                            id={`reason-${rec.id}`}
                            value={pendingReason}
                            onChange={(e) =>
                              setPendingReason(e.target.value as ExclusionReason)
                            }
                            className="w-full rounded-md border border-rose-300 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none"
                          >
                            {EXCLUSION_REASONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setExcludingId(null)}
                              className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateTriage(rec.id, 'excluded', pendingReason);
                                setExcludingId(null);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold rounded-md bg-rose-700 text-white hover:bg-rose-800"
                            >
                              Confirm Exclude
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
