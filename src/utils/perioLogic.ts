import type {
  ClinicalOutcomes,
  EvidenceEntry,
  LiteratureRecord,
  MethodologicalBias,
  PrismaCounts,
  StudyDesignFilter,
  SynthesisReport,
} from '../types/perio';

export const NOT_STATED = 'Not stated in text';

export function normalizeField(value: string | null | undefined): string {
  if (typeof value !== 'string') {
    return NOT_STATED;
  }
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'n/a' ||
    trimmed.toLowerCase() === 'na' ||
    trimmed.toLowerCase() === 'none' ||
    trimmed.toLowerCase() === 'unknown' ||
    trimmed.toLowerCase() === 'not reported' ||
    trimmed.toLowerCase() === 'not mentioned'
  ) {
    return NOT_STATED;
  }
  return trimmed;
}

export function normalizeClinicalOutcomes(
  outcomes?: Partial<ClinicalOutcomes> | null
): ClinicalOutcomes {
  return {
    ppd_mm: normalizeField(outcomes?.ppd_mm),
    cal_mm: normalizeField(outcomes?.cal_mm),
    bop_pct: normalizeField(outcomes?.bop_pct),
    ktw_mm: normalizeField(outcomes?.ktw_mm),
    rec_mm: normalizeField(outcomes?.rec_mm),
    mbl_mm: normalizeField(outcomes?.mbl_mm),
    summary_p_values: normalizeField(outcomes?.summary_p_values),
    source_quote_or_page: normalizeField(outcomes?.source_quote_or_page),
  };
}

export function normalizeMethodologicalBias(
  bias?: Partial<MethodologicalBias> | null
): MethodologicalBias {
  return {
    examiner_blinding_and_calibration: normalizeField(
      bias?.examiner_blinding_and_calibration
    ),
    sample_size_calculation: normalizeField(bias?.sample_size_calculation),
    split_mouth_carryover_or_clustering: normalizeField(
      bias?.split_mouth_carryover_or_clustering
    ),
    smoking_stratification: normalizeField(bias?.smoking_stratification),
    dropouts_and_attrition: normalizeField(bias?.dropouts_and_attrition),
  };
}

export function normalizeEvidenceEntry(
  raw: Partial<EvidenceEntry>,
  fallbackId: string
): EvidenceEntry {
  return {
    id: raw.id && raw.id.trim() ? raw.id.trim() : fallbackId,
    sourceFileName: raw.sourceFileName?.trim() || undefined,
    studyAuthorYear: normalizeField(raw.studyAuthorYear),
    title: normalizeField(raw.title),
    doi: normalizeField(raw.doi),
    studyDesignAndUnit: normalizeField(raw.studyDesignAndUnit),
    caseDefinition: normalizeField(raw.caseDefinition),
    sampleAndFollowUp: normalizeField(raw.sampleAndFollowUp),
    testVsControl: normalizeField(raw.testVsControl),
    clinicalOutcomes: normalizeClinicalOutcomes(raw.clinicalOutcomes),
    methodologicalBias: normalizeMethodologicalBias(raw.methodologicalBias),
    thesisNote: normalizeField(raw.thesisNote),
  };
}

export function computePrismaCounts(records: LiteratureRecord[]): PrismaCounts {
  const exclusionBreakdown: Record<string, number> = {};
  let included = 0;
  let maybe = 0;
  let excluded = 0;
  let pending = 0;

  for (const rec of records) {
    if (rec.triageStatus === 'included') {
      included += 1;
    } else if (rec.triageStatus === 'maybe') {
      maybe += 1;
    } else if (rec.triageStatus === 'excluded') {
      excluded += 1;
      const reason = rec.exclusionReason || 'Unspecified';
      exclusionBreakdown[reason] = (exclusionBreakdown[reason] || 0) + 1;
    } else {
      pending += 1;
    }
  }

  return {
    identified: records.length,
    screened: included + maybe + excluded,
    pending,
    included,
    maybe,
    excluded,
    exclusionBreakdown,
  };
}

export function normalizeDoi(doi: string | null | undefined): string | null {
  if (!doi) return null;
  const cleaned = doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .toLowerCase();
  return cleaned || null;
}

export function normalizeTitleKey(
  title: string,
  year: number | null
): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${cleanTitle}::${year ?? 'ny'}`;
}

export interface RawExternalPaper {
  pmid?: string;
  openAlexId?: string;
  title: string;
  authors: string[];
  year: number | null;
  journal: string;
  doi: string | null;
  abstract: string;
  openAccessUrl: string | null;
  source: 'PubMed' | 'OpenAlex';
  citationCount?: number;
}

export function mergePubMedAndOpenAlex(
  pubmedItems: RawExternalPaper[],
  openAlexItems: RawExternalPaper[]
): LiteratureRecord[] {
  const byKey = new Map<string, LiteratureRecord>();
  const doiToKey = new Map<string, string>();
  const titleToKey = new Map<string, string>();

  const upsert = (item: RawExternalPaper, index: number) => {
    const normDoi = normalizeDoi(item.doi);
    const titleKey = normalizeTitleKey(item.title, item.year);

    let existingKey: string | undefined;
    if (normDoi && doiToKey.has(normDoi)) {
      existingKey = doiToKey.get(normDoi);
    } else if (titleToKey.has(titleKey)) {
      existingKey = titleToKey.get(titleKey);
    }

    if (existingKey && byKey.has(existingKey)) {
      const prev = byKey.get(existingKey)!;
      const mergedSource =
        prev.source === item.source ? prev.source : 'PubMed + OpenAlex';
      byKey.set(existingKey, {
        ...prev,
        pmid: prev.pmid || item.pmid,
        openAlexId: prev.openAlexId || item.openAlexId,
        doi: prev.doi || normDoi,
        openAccessUrl: prev.openAccessUrl || item.openAccessUrl,
        abstract:
          prev.abstract && prev.abstract.length >= (item.abstract?.length || 0)
            ? prev.abstract
            : item.abstract || prev.abstract,
        authors: prev.authors.length > 0 ? prev.authors : item.authors,
        journal: prev.journal || item.journal,
        year: prev.year ?? item.year,
        citationCount: prev.citationCount ?? item.citationCount,
        source: mergedSource,
      });
      if (normDoi) doiToKey.set(normDoi, existingKey);
      titleToKey.set(titleKey, existingKey);
      return;
    }

    const key =
      normDoi ||
      (item.pmid ? `pmid:${item.pmid}` : `oa:${item.openAlexId || index}`) +
        `:${index}`;
    const record: LiteratureRecord = {
      id: key,
      pmid: item.pmid,
      openAlexId: item.openAlexId,
      title: item.title.trim() || 'Untitled Publication',
      authors: item.authors,
      year: item.year,
      journal: item.journal.trim() || 'Journal Not Specified',
      doi: normDoi,
      abstract: item.abstract?.trim() || '',
      openAccessUrl: item.openAccessUrl,
      source: item.source,
      relevanceLabel: 'Unclassified',
      relevanceReason: 'Awaiting relevance evaluation',
      detectedDesign: 'Unclassified',
      triageStatus: 'pending',
      citationCount: item.citationCount,
    };

    byKey.set(key, record);
    if (normDoi) doiToKey.set(normDoi, key);
    titleToKey.set(titleKey, key);
  };

  pubmedItems.forEach((p, idx) => upsert(p, idx));
  openAlexItems.forEach((p, idx) => upsert(p, idx + pubmedItems.length));

  return Array.from(byKey.values());
}

export function buildPubMedStudyDesignFilterClause(
  designs: StudyDesignFilter[]
): string {
  const parts: string[] = [];
  if (designs.includes('Systematic Review / Meta-Analysis')) {
    parts.push(
      '("Systematic Review"[pt] OR "Meta-Analysis"[pt] OR systematic review[tiab] OR meta-analysis[tiab])'
    );
  }
  if (designs.includes('RCT')) {
    parts.push(
      '("Randomized Controlled Trial"[pt] OR randomized controlled trial[tiab] OR split-mouth[tiab])'
    );
  }
  if (designs.includes('Cohort / Case-Control')) {
    parts.push(
      '("Cohort Studies"[Mesh] OR "Case-Control Studies"[Mesh] OR cohort[tiab] OR case-control[tiab])'
    );
  }
  return parts.length > 0 ? `(${parts.join(' OR ')})` : '';
}

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r?\n/g, ' ').trim();
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function formatOutcomesCell(outcomes: ClinicalOutcomes): string {
  return [
    `ppd_mm: ${outcomes.ppd_mm}`,
    `cal_mm: ${outcomes.cal_mm}`,
    `bop_pct: ${outcomes.bop_pct}`,
    `ktw_mm: ${outcomes.ktw_mm}`,
    `rec_mm: ${outcomes.rec_mm}`,
    `mbl_mm: ${outcomes.mbl_mm}`,
    `p-values: ${outcomes.summary_p_values}`,
    `Source: ${outcomes.source_quote_or_page}`,
  ].join(' | ');
}

export function formatBiasCell(bias: MethodologicalBias): string {
  return [
    `Blinding & Calibration: ${bias.examiner_blinding_and_calibration}`,
    `Sample Size Calc: ${bias.sample_size_calculation}`,
    `Split-Mouth / Clustering: ${bias.split_mouth_carryover_or_clustering}`,
    `Smoking: ${bias.smoking_stratification}`,
    `Dropouts: ${bias.dropouts_and_attrition}`,
  ].join(' | ');
}

export function exportMatrixToCsv(entries: EvidenceEntry[]): string {
  const headers = [
    'Study (Author, Year)',
    'Title',
    'DOI',
    'Study Design & Unit of Analysis',
    'Case Definition / Classification',
    'Sample Size & Follow-up Windows',
    'Test vs. Control',
    'ppd_mm',
    'cal_mm',
    'bop_pct',
    'ktw_mm',
    'rec_mm',
    'mbl_mm',
    'Reported p-values',
    'source_quote_or_page',
    'Examiner Blinding & Calibration',
    'Sample Size Calculation',
    'Split-Mouth Carryover / Clustering',
    'Smoking Stratification',
    'Dropouts & Attrition',
    'Thesis Note',
  ];

  const rows = entries.map((entry) => [
    entry.studyAuthorYear,
    entry.title,
    entry.doi,
    entry.studyDesignAndUnit,
    entry.caseDefinition,
    entry.sampleAndFollowUp,
    entry.testVsControl,
    entry.clinicalOutcomes.ppd_mm,
    entry.clinicalOutcomes.cal_mm,
    entry.clinicalOutcomes.bop_pct,
    entry.clinicalOutcomes.ktw_mm,
    entry.clinicalOutcomes.rec_mm,
    entry.clinicalOutcomes.mbl_mm,
    entry.clinicalOutcomes.summary_p_values,
    entry.clinicalOutcomes.source_quote_or_page,
    entry.methodologicalBias.examiner_blinding_and_calibration,
    entry.methodologicalBias.sample_size_calculation,
    entry.methodologicalBias.split_mouth_carryover_or_clustering,
    entry.methodologicalBias.smoking_stratification,
    entry.methodologicalBias.dropouts_and_attrition,
    entry.thesisNote,
  ]);

  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

export function exportMatrixToMarkdown(
  entries: EvidenceEntry[],
  synthesis?: SynthesisReport | null
): string {
  const lines: string[] = [
    '# PerioMatrix Evidence Extraction & Thesis Synthesis',
    '',
    '## Extracted Clinical Evidence Matrix',
    '',
    '| Study (Author, Year) | Study Design & Unit of Analysis | Case Definition / Classification | Sample Size & Follow-up Windows | Test vs. Control | Clinical & Radiographic Outcomes (PPD, CAL, BOP, KTW, REC, MBL) | Methodological / Bias Notes | Thesis Note |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  for (const entry of entries) {
    lines.push(
      `| ${escapeMarkdownCell(entry.studyAuthorYear)} | ${escapeMarkdownCell(entry.studyDesignAndUnit)} | ${escapeMarkdownCell(entry.caseDefinition)} | ${escapeMarkdownCell(entry.sampleAndFollowUp)} | ${escapeMarkdownCell(entry.testVsControl)} | ${escapeMarkdownCell(formatOutcomesCell(entry.clinicalOutcomes))} | ${escapeMarkdownCell(formatBiasCell(entry.methodologicalBias))} | ${escapeMarkdownCell(entry.thesisNote)} |`
    );
  }

  if (synthesis) {
    lines.push('', '## Consensus vs. Contradictions', '');
    lines.push('### Consensus Findings');
    for (const point of synthesis.consensusPoints) {
      lines.push(`- ${point}`);
    }
    lines.push('', '### Contradictions & Methodological Drivers');
    for (const item of synthesis.contradictions) {
      lines.push(`- **${item.topic}**: ${item.conflictSummary}`);
      if (item.methodologicalDrivers.length > 0) {
        lines.push(
          `  - Methodological drivers: ${item.methodologicalDrivers.join('; ')}`
        );
      }
    }
    lines.push('', '## Literature Review Outline', '');
    for (const section of synthesis.literatureReviewOutline) {
      lines.push(`### ${section.sectionTitle}`);
      for (const bullet of section.bullets) {
        lines.push(`- ${bullet}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function exportReferencesToRis(
  entries: EvidenceEntry[],
  literature: LiteratureRecord[]
): string {
  const blocks: string[] = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    const cleanDoi = normalizeDoi(entry.doi === NOT_STATED ? null : entry.doi);
    const key = cleanDoi || entry.studyAuthorYear;
    seenKeys.add(key);

    const yearMatch = entry.studyAuthorYear.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : '';

    const risLines = [
      'TY  - JOUR',
      `TI  - ${entry.title !== NOT_STATED ? entry.title : entry.studyAuthorYear}`,
      `AU  - ${entry.studyAuthorYear.replace(/\s*\(?(19|20)\d{2}\)?/, '').trim()}`,
    ];
    if (year) risLines.push(`PY  - ${year}`);
    if (cleanDoi) risLines.push(`DO  - ${cleanDoi}`);
    risLines.push(
      `N1  - Design: ${entry.studyDesignAndUnit} | Case Definition: ${entry.caseDefinition} | Thesis Note: ${entry.thesisNote}`
    );
    risLines.push('ER  - ');
    blocks.push(risLines.join('\n'));
  }

  for (const rec of literature) {
    if (rec.triageStatus !== 'included') continue;
    const cleanDoi = normalizeDoi(rec.doi);
    if (cleanDoi && seenKeys.has(cleanDoi)) continue;

    const risLines = ['TY  - JOUR', `TI  - ${rec.title}`];
    for (const author of rec.authors) {
      risLines.push(`AU  - ${author}`);
    }
    if (rec.year) risLines.push(`PY  - ${rec.year}`);
    if (rec.journal) risLines.push(`JO  - ${rec.journal}`);
    if (cleanDoi) risLines.push(`DO  - ${cleanDoi}`);
    if (rec.openAccessUrl) risLines.push(`UR  - ${rec.openAccessUrl}`);
    if (rec.abstract) risLines.push(`AB  - ${rec.abstract.replace(/\r?\n/g, ' ')}`);
    risLines.push('ER  - ');
    blocks.push(risLines.join('\n'));
  }

  return blocks.join('\n\n');
}

function makeBibtexKey(authorYear: string, idx: number): string {
  const clean = authorYear
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 20);
  return clean ? `${clean}_${idx + 1}` : `perio_${idx + 1}`;
}

export function exportReferencesToBibtex(
  entries: EvidenceEntry[],
  literature: LiteratureRecord[]
): string {
  const blocks: string[] = [];
  const seenDois = new Set<string>();

  entries.forEach((entry, idx) => {
    const cleanDoi = normalizeDoi(entry.doi === NOT_STATED ? null : entry.doi);
    if (cleanDoi) seenDois.add(cleanDoi);

    const yearMatch = entry.studyAuthorYear.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : 'n.d.';
    const author = entry.studyAuthorYear
      .replace(/\s*\(?(19|20)\d{2}\)?/, '')
      .trim();
    const key = makeBibtexKey(entry.studyAuthorYear, idx);
    const title = entry.title !== NOT_STATED ? entry.title : entry.studyAuthorYear;

    const fields = [
      `  author = {${author}}`,
      `  title = {${title}}`,
      `  year = {${year}}`,
    ];
    if (cleanDoi) fields.push(`  doi = {${cleanDoi}}`);
    fields.push(`  note = {${entry.thesisNote}}`);

    blocks.push(`@article{${key},\n${fields.join(',\n')}\n}`);
  });

  const includedRefs = literature.filter((rec) => {
    if (rec.triageStatus !== 'included') return false;
    const cleanDoi = normalizeDoi(rec.doi);
    return !(cleanDoi && seenDois.has(cleanDoi));
  });

  includedRefs.forEach((rec, idx) => {
    const firstAuthor = rec.authors[0] || 'Unknown';
    const key = makeBibtexKey(`${firstAuthor}${rec.year ?? ''}`, entries.length + idx);
    const fields = [
      `  author = {${rec.authors.join(' and ') || 'Unknown'}}`,
      `  title = {${rec.title}}`,
      `  journal = {${rec.journal}}`,
      `  year = {${rec.year ?? 'n.d.'}}`,
    ];
    if (rec.doi) fields.push(`  doi = {${rec.doi}}`);
    if (rec.openAccessUrl) fields.push(`  url = {${rec.openAccessUrl}}`);

    blocks.push(`@article{${key},\n${fields.join(',\n')}\n}`);
  });

  return blocks.join('\n\n');
}
