import { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Database,
  Download,
  FileText,
  FileUp,
  LayoutGrid,
  Loader2,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import type {
  EvidenceEntry,
  LiteratureRecord,
  SynthesisReport,
} from '../types/perio';
import {
  exportMatrixToCsv,
  exportMatrixToMarkdown,
  exportReferencesToBibtex,
  exportReferencesToRis,
  NOT_STATED,
} from '../utils/perioLogic';

interface EvidenceMatrixTabProps {
  entries: EvidenceEntry[];
  onAddEntry: (entry: EvidenceEntry) => void;
  onRemoveEntry: (id: string) => void;
  onClearEntries: () => void;
  onLoadSampleDataset: () => void;
  synthesis: SynthesisReport | null;
  onSetSynthesis: (report: SynthesisReport | null) => void;
  researchContext: string;
  literatureRecords: LiteratureRecord[];
}

const APPRAISAL_CHECKLIST = [
  {
    key: 'examiner_blinding_and_calibration' as const,
    label: 'Examiner Blinding & Calibration',
    guidance:
      'Verify whether outcome assessors were masked to test/control allocation and calibrated (intra-/inter-examiner kappa or ICC).',
  },
  {
    key: 'sample_size_calculation' as const,
    label: 'Sample-Size / Power Calculation',
    guidance:
      'Check if an a priori power calculation (alpha, power, target effect size in mm) was stated before enrollment.',
  },
  {
    key: 'split_mouth_carryover_or_clustering' as const,
    label: 'Split-Mouth Carryover & Clustering',
    guidance:
      'For split-mouth or multiple-defect trials, check whether paired statistics or patient-level clustering adjustments were applied.',
  },
  {
    key: 'smoking_stratification' as const,
    label: 'Smoking Stratification',
    guidance:
      'Confirm whether smokers were excluded, stratified, or balanced across arms, as smoking strongly attenuates root coverage and CAL gain.',
  },
  {
    key: 'dropouts_and_attrition' as const,
    label: 'Dropouts & Attrition Handling',
    guidance:
      'Note loss-to-follow-up counts, reasons, and whether Intention-to-Treat (ITT) or Per-Protocol (PP) analysis was reported.',
  },
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      if (!base64) {
        reject(new Error(`Unable to read ${file.name}`));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function EvidenceMatrixTab({
  entries,
  onAddEntry,
  onRemoveEntry,
  onClearEntries,
  onLoadSampleDataset,
  synthesis,
  onSetSynthesis,
  researchContext,
  literatureRecords,
}: EvidenceMatrixTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [pastedLabel, setPastedLabel] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [extractingStatus, setExtractingStatus] = useState<string | null>(null);
  const [synthesizing, setSynthesizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedOutline, setCopiedOutline] = useState(false);
  const [copiedBiasPrompt, setCopiedBiasPrompt] = useState(false);
  const [showBiasHelper, setShowBiasHelper] = useState(false);
  const [lastExportLabel, setLastExportLabel] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const pdfFiles = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfFiles.length === 0) {
      setErrorMsg('Please select valid PDF (.pdf) files.');
      return;
    }

    setErrorMsg(null);
    const newlyExtracted: EvidenceEntry[] = [];

    for (let i = 0; i < pdfFiles.length; i += 1) {
      const file = pdfFiles[i];
      setExtractingStatus(
        `Extracting paper ${i + 1} of ${pdfFiles.length}: ${file.name}`
      );
      try {
        const base64Data = await readFileAsBase64(file);
        const res = await fetch('/api/extract-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: 'application/pdf',
            base64Data,
            researchContext,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Failed to extract ${file.name}`);
        }
        if (data.entry) {
          onAddEntry(data.entry);
          newlyExtracted.push(data.entry);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Error on ${file.name}: ${err.message}`
            : `Failed extracting ${file.name}`
        );
        break;
      }
    }

    setExtractingStatus(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    const combined = [...entries, ...newlyExtracted];
    if (newlyExtracted.length > 0 && combined.length >= 1) {
      await runSynthesis(combined);
    }
  };

  const handleExtractPastedText = async () => {
    if (pastedText.trim().length < 30) {
      setErrorMsg(
        'Paste at least 30 characters of study text (Abstract, Methods, and Results) to extract.'
      );
      return;
    }

    setErrorMsg(null);
    setExtractingStatus('Extracting structured Periodontology fields from text...');
    try {
      const res = await fetch('/api/extract-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: pastedLabel.trim() || 'Pasted Study Text',
          pastedText: pastedText.trim(),
          researchContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to extract study from text.');
      }
      if (data.entry) {
        onAddEntry(data.entry);
        setPastedText('');
        setPastedLabel('');
        await runSynthesis([...entries, data.entry]);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Text extraction failed.'
      );
    } finally {
      setExtractingStatus(null);
    }
  };

  const runSynthesis = async (targetEntries: EvidenceEntry[]) => {
    if (targetEntries.length === 0) return;
    setSynthesizing(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/synthesize-evidence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: targetEntries,
          researchQuestion: researchContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate synthesis.');
      }
      onSetSynthesis(data.synthesis || null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Synthesis generation failed.'
      );
    } finally {
      setSynthesizing(false);
    }
  };

  const handleExport = (format: 'csv' | 'md' | 'ris' | 'bib') => {
    if (format === 'csv') {
      downloadTextFile(
        'periomatrix-evidence.csv',
        exportMatrixToCsv(entries),
        'text/csv;charset=utf-8'
      );
      setLastExportLabel('CSV exported');
    } else if (format === 'md') {
      downloadTextFile(
        'periomatrix-evidence.md',
        exportMatrixToMarkdown(entries, synthesis),
        'text/markdown;charset=utf-8'
      );
      setLastExportLabel('Markdown exported');
    } else if (format === 'ris') {
      downloadTextFile(
        'periomatrix-references.ris',
        exportReferencesToRis(entries, literatureRecords),
        'application/x-research-info-systems;charset=utf-8'
      );
      setLastExportLabel('RIS exported');
    } else {
      downloadTextFile(
        'periomatrix-references.bib',
        exportReferencesToBibtex(entries, literatureRecords),
        'application/x-bibtex;charset=utf-8'
      );
      setLastExportLabel('BibTeX exported');
    }
    setTimeout(() => setLastExportLabel(null), 3000);
  };

  const handleCopyOutline = async () => {
    if (!synthesis) return;
    const text = synthesis.literatureReviewOutline
      .map(
        (sec) =>
          `${sec.sectionTitle}\n${sec.bullets.map((b) => `- ${b}`).join('\n')}`
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOutline(true);
      setTimeout(() => setCopiedOutline(false), 2500);
    } catch {
      setErrorMsg('Clipboard access denied. Use Export Markdown instead.');
    }
  };

  const handleCopyAppraisalChecklist = async () => {
    const lines = [
      'Periodontology Thesis Risk-of-Bias & Methodological Appraisal Summary',
      ...entries.map(
        (e) =>
          `\n${e.studyAuthorYear}:\n- Examiner blinding & calibration: ${e.methodologicalBias.examiner_blinding_and_calibration}\n- Sample-size calculation: ${e.methodologicalBias.sample_size_calculation}\n- Split-mouth / clustering: ${e.methodologicalBias.split_mouth_carryover_or_clustering}\n- Smoking stratification: ${e.methodologicalBias.smoking_stratification}\n- Dropouts & attrition: ${e.methodologicalBias.dropouts_and_attrition}`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedBiasPrompt(true);
      setTimeout(() => setCopiedBiasPrompt(false), 2500);
    } catch {
      setErrorMsg('Clipboard access denied.');
    }
  };

  const renderValue = (val: string) => {
    if (val === NOT_STATED) {
      return <span className="italic text-slate-400">{NOT_STATED}</span>;
    }
    return <span className="text-slate-800">{val}</span>;
  };

  return (
    <div className="space-y-8">
      {/* Section 1: PDF Upload & Fallback Text Paste Workbench */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Native PDF Evidence Extractor
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Upload one or more clinical trial PDFs (processed sequentially via Gemini native PDF reading) or paste study text. Unreported metrics are strictly marked{' '}
              <span className="font-mono text-xs text-slate-800">
                {NOT_STATED}
              </span>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadSampleDataset}
            className="inline-flex items-center gap-2 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Database className="h-3.5 w-3.5" />
            Load Sample Dataset (PRF vs. CTG)
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Multi-PDF Dropzone */}
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilesSelected(e.dataTransfer.files);
              }}
              className={`flex-1 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragActive
                  ? 'border-teal-600 bg-teal-50/50'
                  : 'border-slate-300 bg-slate-50/70'
              }`}
            >
              <FileUp className="h-7 w-7 text-teal-700 mb-2.5" />
              <p className="text-sm font-semibold text-slate-900">
                Upload Periodontology PDFs
              </p>
              <p className="mt-1 text-xs text-slate-600 max-w-xs leading-relaxed">
                Select multiple full-text PDFs. Papers are queued and extracted one at a time with strict JSON fields and source verification quotes.
              </p>
              <input
                ref={fileInputRef}
                id="pdf-upload-input"
                type="file"
                accept="application/pdf"
                multiple
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={Boolean(extractingStatus)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" />
                Select PDF Files
              </button>
            </div>
          </div>

          {/* Fallback Text-Paste Box */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="fallback-paste-text"
                className="text-xs font-semibold text-slate-800"
              >
                Fallback Text-Paste Box (Methods, Results, or Abstract)
              </label>
              <input
                type="text"
                aria-label="Optional source label"
                value={pastedLabel}
                onChange={(e) => setPastedLabel(e.target.value)}
                placeholder="Optional label (e.g. Aroca 2013)"
                className="w-52 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <textarea
              id="fallback-paste-text"
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste clinical trial Methods & Results text here if a PDF is unavailable or paywalled..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Extracts ppd_mm, cal_mm, bop_pct, ktw_mm, rec_mm, mbl_mm, source quote &amp; bias appraisal
              </span>
              <button
                type="button"
                onClick={handleExtractPastedText}
                disabled={Boolean(extractingStatus)}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {extractingStatus ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Extract Study Row
              </button>
            </div>
          </div>
        </div>

        {extractingStatus && (
          <div
            aria-live="polite"
            className="mt-4 flex items-center gap-2.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-900"
          >
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>{extractingStatus}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Section 2: Evidence Matrix Table + Risk-of-Bias Helper + Export Bar */}
      <section className="space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Periodontology Evidence Matrix ({entries.length}{' '}
              {entries.length === 1 ? 'study' : 'studies'})
            </h2>
            <p className="text-xs text-slate-600">
              Clinical metrics separated from methodological bias appraisal, with source verification quotes and Zotero/Mendeley exports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {lastExportLabel && (
              <span className="text-xs font-medium text-emerald-700 mr-1">
                {lastExportLabel}
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowBiasHelper((prev) => !prev)}
              aria-expanded={showBiasHelper}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap mr-1 ${
                showBiasHelper
                  ? 'border-teal-700 bg-teal-50 text-teal-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
              Risk-of-Bias Helper
              {showBiasHelper ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {entries.length > 0 && (
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-pressed={viewMode === 'table'}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'table'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  aria-pressed={viewMode === 'cards'}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'cards'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Cards
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('md')}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() => handleExport('ris')}
              disabled={
                entries.length === 0 &&
                literatureRecords.filter((r) => r.triageStatus === 'included')
                  .length === 0
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              RIS
            </button>
            <button
              type="button"
              onClick={() => handleExport('bib')}
              disabled={
                entries.length === 0 &&
                literatureRecords.filter((r) => r.triageStatus === 'included')
                  .length === 0
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              BibTeX
            </button>
            {entries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => runSynthesis(entries)}
                  disabled={synthesizing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {synthesizing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {synthesizing ? 'Synthesizing...' : 'Regenerate Synthesis'}
                </button>
                <button
                  type="button"
                  onClick={onClearEntries}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 hover:border-rose-200 whitespace-nowrap"
                >
                  Clear
                </button>
              </>
            )}
          </div>
        </div>

        {/* Toggleable Risk-of-Bias & Appraisal Helper */}
        {showBiasHelper && (
          <div
            data-testid="risk-of-bias-helper"
            className="bg-white border border-teal-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-teal-700" />
                  Master&apos;s Thesis Risk-of-Bias &amp; Appraisal Helper
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Audits methodological quality separately from clinical outcomes so RoB 2 / ROBINS-I flaws are visible before writing your discussion.
                </p>
              </div>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyAppraisalChecklist}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedBiasPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      Copied Appraisal Summary
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="h-3.5 w-3.5" />
                      Copy Bias Summary
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              {APPRAISAL_CHECKLIST.map((item) => {
                const reportedCount = entries.filter(
                  (e) => e.methodologicalBias[item.key] !== NOT_STATED
                ).length;
                return (
                  <div
                    key={item.key}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {item.label}
                      </span>
                      {entries.length > 0 && (
                        <span className="font-mono text-[11px] text-teal-800 shrink-0 tabular-nums">
                          {reportedCount}/{entries.length}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {item.guidance}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {entries.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900">
              Your Evidence Matrix is empty
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
              Upload Periodontology PDFs above, paste study text into the fallback box, or click &ldquo;Load Sample Dataset (PRF vs. CTG)&rdquo; in the extractor header to inspect the 8-column matrix and thesis synthesis.
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="space-y-4" data-testid="evidence-matrix-cards">
            {entries.map((entry) => (
              <article
                key={entry.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {entry.studyAuthorYear}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">{entry.title}</p>
                    <p className="font-mono text-[11px] text-slate-500 mt-1">
                      DOI: {renderValue(entry.doi)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveEntry(entry.id)}
                    aria-label={`Remove ${entry.studyAuthorYear}`}
                    className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-slate-700 mb-1">
                      Study Design &amp; Unit of Analysis
                    </p>
                    <p className="leading-relaxed">
                      {renderValue(entry.studyDesignAndUnit)}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-700 mb-1">
                      Case Definition / Classification
                    </p>
                    <p className="leading-relaxed">
                      {renderValue(entry.caseDefinition)}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-700 mb-1">
                      Sample &amp; Follow-up Windows
                    </p>
                    <p className="leading-relaxed tabular-nums">
                      {renderValue(entry.sampleAndFollowUp)}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-700 mb-1">
                      Test vs. Control
                    </p>
                    <p className="leading-relaxed">
                      {renderValue(entry.testVsControl)}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-700 mb-1">Thesis Note</p>
                    <p className="leading-relaxed">
                      {renderValue(entry.thesisNote)}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Clinical &amp; Radiographic Outcomes
                  </p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs tabular-nums">
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">ppd_mm</dt>
                      <dd>{renderValue(entry.clinicalOutcomes.ppd_mm)}</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">cal_mm</dt>
                      <dd>{renderValue(entry.clinicalOutcomes.cal_mm)}</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">bop_pct</dt>
                      <dd>{renderValue(entry.clinicalOutcomes.bop_pct)}</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">ktw_mm</dt>
                      <dd>{renderValue(entry.clinicalOutcomes.ktw_mm)}</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">rec_mm</dt>
                      <dd>{renderValue(entry.clinicalOutcomes.rec_mm)}</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">mbl_mm</dt>
                      <dd>{renderValue(entry.clinicalOutcomes.mbl_mm)}</dd>
                    </div>
                  </dl>
                  <div className="mt-2.5 space-y-1 text-xs">
                    <p>
                      <span className="font-mono font-semibold text-teal-800">
                        Reported p-values:{' '}
                      </span>
                      {renderValue(entry.clinicalOutcomes.summary_p_values)}
                    </p>
                    <p>
                      <span className="font-mono font-semibold text-slate-600">
                        Source verification:{' '}
                      </span>
                      {renderValue(entry.clinicalOutcomes.source_quote_or_page)}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Methodological &amp; Risk-of-Bias Appraisal
                  </p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <dt className="font-medium text-slate-600">
                        Examiner Blinding &amp; Calibration
                      </dt>
                      <dd>
                        {renderValue(
                          entry.methodologicalBias.examiner_blinding_and_calibration
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-600">
                        Sample-Size Calculation
                      </dt>
                      <dd>
                        {renderValue(entry.methodologicalBias.sample_size_calculation)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-600">
                        Split-Mouth Carryover / Clustering
                      </dt>
                      <dd>
                        {renderValue(
                          entry.methodologicalBias.split_mouth_carryover_or_clustering
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-600">
                        Smoking Stratification
                      </dt>
                      <dd>
                        {renderValue(entry.methodologicalBias.smoking_stratification)}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-medium text-slate-600">
                        Dropouts &amp; Attrition
                      </dt>
                      <dd>
                        {renderValue(entry.methodologicalBias.dropouts_and_attrition)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>
                8 Periodontology columns active (sticky Author/Year column)
              </span>
              <span className="font-mono">
                Scroll table horizontally or switch to Cards view
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table
                  className="w-full border-collapse text-left text-xs"
                  data-testid="evidence-matrix-table"
                >
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-3 px-3.5 min-w-[165px] sticky left-0 z-10 bg-slate-50 border-r border-slate-200">
                        Study (Author, Year)
                      </th>
                      <th className="py-3 px-3.5 min-w-[155px]">
                        Study Design &amp; Unit of Analysis
                      </th>
                      <th className="py-3 px-3.5 min-w-[155px]">
                        Case Definition / Classification
                      </th>
                      <th className="py-3 px-3.5 min-w-[155px]">
                        Sample &amp; Follow-up Windows
                      </th>
                      <th className="py-3 px-3.5 min-w-[165px]">Test vs. Control</th>
                      <th className="py-3 px-3.5 min-w-[300px]">
                        Clinical &amp; Radiographic Outcomes (PPD, CAL, BOP, KTW, REC, MBL)
                      </th>
                      <th className="py-3 px-3.5 min-w-[230px]">
                        Methodological / Bias Notes
                      </th>
                      <th className="py-3 px-3.5 min-w-[175px]">Thesis Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 align-top">
                    {entries.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-3.5 px-4 sticky left-0 z-10 bg-white border-r border-slate-200">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-slate-900">
                              {entry.studyAuthorYear}
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveEntry(entry.id)}
                              aria-label={`Remove ${entry.studyAuthorYear}`}
                              className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="mt-1 text-slate-600 leading-snug line-clamp-3">
                            {renderValue(entry.title)}
                          </div>
                          <div className="mt-1.5 font-mono text-[11px] text-slate-500">
                            DOI: {renderValue(entry.doi)}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 leading-relaxed">
                          {renderValue(entry.studyDesignAndUnit)}
                        </td>

                        <td className="py-3.5 px-4 leading-relaxed">
                          {renderValue(entry.caseDefinition)}
                        </td>

                        <td className="py-3.5 px-4 leading-relaxed tabular-nums">
                          {renderValue(entry.sampleAndFollowUp)}
                        </td>

                        <td className="py-3.5 px-4 leading-relaxed">
                          {renderValue(entry.testVsControl)}
                        </td>

                        <td className="py-3.5 px-4">
                          <dl className="space-y-1.5 font-mono text-[11px] tabular-nums leading-snug">
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                ppd_mm:{' '}
                              </dt>
                              <dd className="inline font-sans text-xs">
                                {renderValue(entry.clinicalOutcomes.ppd_mm)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                cal_mm:{' '}
                              </dt>
                              <dd className="inline font-sans text-xs">
                                {renderValue(entry.clinicalOutcomes.cal_mm)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                bop_pct:{' '}
                              </dt>
                              <dd className="inline font-sans text-xs">
                                {renderValue(entry.clinicalOutcomes.bop_pct)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                ktw_mm:{' '}
                              </dt>
                              <dd className="inline font-sans text-xs">
                                {renderValue(entry.clinicalOutcomes.ktw_mm)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                rec_mm:{' '}
                              </dt>
                              <dd className="inline font-sans text-xs">
                                {renderValue(entry.clinicalOutcomes.rec_mm)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                mbl_mm:{' '}
                              </dt>
                              <dd className="inline font-sans text-xs">
                                {renderValue(entry.clinicalOutcomes.mbl_mm)}
                              </dd>
                            </div>
                            <div className="pt-1 border-t border-slate-100">
                              <dt className="inline font-semibold text-teal-800">
                                p-values:{' '}
                              </dt>
                              <dd className="inline font-sans text-xs">
                                {renderValue(entry.clinicalOutcomes.summary_p_values)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-600">
                                Source:{' '}
                              </dt>
                              <dd className="inline font-sans text-[11px] text-slate-600">
                                {renderValue(entry.clinicalOutcomes.source_quote_or_page)}
                              </dd>
                            </div>
                          </dl>
                        </td>

                        <td className="py-3.5 px-4">
                          <dl className="space-y-1.5 text-[11px] leading-snug">
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                Blinding:{' '}
                              </dt>
                              <dd className="inline text-xs">
                                {renderValue(
                                  entry.methodologicalBias.examiner_blinding_and_calibration
                                )}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                Power:{' '}
                              </dt>
                              <dd className="inline text-xs">
                                {renderValue(
                                  entry.methodologicalBias.sample_size_calculation
                                )}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                Clustering:{' '}
                              </dt>
                              <dd className="inline text-xs">
                                {renderValue(
                                  entry.methodologicalBias.split_mouth_carryover_or_clustering
                                )}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                Smoking:{' '}
                              </dt>
                              <dd className="inline text-xs">
                                {renderValue(
                                  entry.methodologicalBias.smoking_stratification
                                )}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline font-semibold text-slate-700">
                                Dropouts:{' '}
                              </dt>
                              <dd className="inline text-xs">
                                {renderValue(
                                  entry.methodologicalBias.dropouts_and_attrition
                                )}
                              </dd>
                            </div>
                          </dl>
                        </td>

                        <td className="py-3.5 px-4 leading-relaxed text-slate-700">
                          {renderValue(entry.thesisNote)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Consensus vs. Contradictions & Bulleted Literature Review Outline */}
      {entries.length > 0 && synthesis && (
        <section
          className="grid grid-cols-1 xl:grid-cols-12 gap-6"
          data-testid="synthesis-section"
        >
          {/* Consensus vs. Contradictions */}
          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                Consensus vs. Contradictions
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Cross-study clinical agreement and methodological explanations for divergent trial results.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
                Areas of Clinical Consensus
              </h3>
              <ul className="space-y-2 text-sm text-slate-700 leading-relaxed list-disc pl-5">
                {synthesis.consensusPoints.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h3 className="text-xs font-semibold text-amber-800 uppercase tracking-wider">
                Contradictions &amp; Methodological Drivers
              </h3>
              <div className="space-y-4">
                {synthesis.contradictions.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2"
                  >
                    <h4 className="text-sm font-semibold text-slate-900">
                      {item.topic}
                    </h4>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {item.conflictSummary}
                    </p>
                    {item.methodologicalDrivers.length > 0 && (
                      <div className="pt-1">
                        <p className="text-xs font-medium text-slate-800 mb-1">
                          Why studies diverge:
                        </p>
                        <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                          {item.methodologicalDrivers.map((driver, dIdx) => (
                            <li key={dIdx}>{driver}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bulleted Literature Review Outline */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-teal-700" />
                  Literature Review Outline
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Structured thesis narrative with [Author, Year] citation placeholders.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyOutline}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copiedOutline ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    Copy Outline
                  </>
                )}
              </button>
            </div>

            <div className="space-y-4">
              {synthesis.literatureReviewOutline.map((sec, idx) => (
                <div key={idx} className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-900">
                    {sec.sectionTitle}
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
                    {sec.bullets.map((b, bIdx) => (
                      <li key={bIdx}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
