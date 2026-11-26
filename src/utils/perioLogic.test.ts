import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePrismaCounts,
  exportMatrixToCsv,
  exportMatrixToMarkdown,
  exportReferencesToBibtex,
  exportReferencesToRis,
  mergePubMedAndOpenAlex,
  normalizeEvidenceEntry,
  NOT_STATED,
} from './perioLogic';
import type { LiteratureRecord } from '../types/perio';

test('computePrismaCounts tracks identified, screened, included, maybe, excluded, and exclusion breakdown accurately', () => {
  const records: LiteratureRecord[] = [
    {
      id: '1',
      title: 'Trial A',
      authors: ['Tunali M'],
      year: 2015,
      journal: 'J Periodontol',
      doi: '10.1902/jop.2015.1',
      abstract: 'Abstract',
      openAccessUrl: null,
      source: 'PubMed',
      relevanceLabel: 'High Relevance',
      relevanceReason: 'Directly compares L-PRF and CTG',
      detectedDesign: 'RCT',
      triageStatus: 'included',
    },
    {
      id: '2',
      title: 'Animal Study B',
      authors: ['Doe J'],
      year: 2020,
      journal: 'J Clin Periodontol',
      doi: '10.1111/jcpe.2',
      abstract: 'Beagle dog study',
      openAccessUrl: null,
      source: 'OpenAlex',
      relevanceLabel: 'Low Relevance',
      relevanceReason: 'Preclinical canine model',
      detectedDesign: 'Animal Study',
      triageStatus: 'excluded',
      exclusionReason: 'In vitro / animal only',
    },
    {
      id: '3',
      title: 'Borderline Study C',
      authors: ['Smith A'],
      year: 2023,
      journal: 'Clin Oral Investig',
      doi: null,
      abstract: 'Unclear follow-up',
      openAccessUrl: 'https://example.org/oa.pdf',
      source: 'OpenAlex',
      relevanceLabel: 'Moderate Relevance',
      relevanceReason: 'Needs full-text check',
      detectedDesign: 'RCT',
      triageStatus: 'maybe',
    },
    {
      id: '4',
      title: 'Pending Study D',
      authors: ['Lee B'],
      year: 2024,
      journal: 'J Periodontol',
      doi: null,
      abstract: 'Pending',
      openAccessUrl: null,
      source: 'PubMed',
      relevanceLabel: 'Moderate Relevance',
      relevanceReason: 'Pending',
      detectedDesign: 'Cohort',
      triageStatus: 'pending',
    },
  ];

  const counts = computePrismaCounts(records);
  assert.equal(counts.identified, 4);
  assert.equal(counts.screened, 3);
  assert.equal(counts.included, 1);
  assert.equal(counts.maybe, 1);
  assert.equal(counts.excluded, 1);
  assert.equal(counts.pending, 1);
  assert.equal(counts.exclusionBreakdown['In vitro / animal only'], 1);
});

test('mergePubMedAndOpenAlex deduplicates by normalized DOI and enriches OA links', () => {
  const merged = mergePubMedAndOpenAlex(
    [
      {
        pmid: '25600001',
        title: 'L-PRF versus CTG in gingival recession',
        authors: ['Tunali M', 'Ozdemir H'],
        year: 2015,
        journal: 'Int J Periodontics Restorative Dent',
        doi: 'https://doi.org/10.11607/PRD.2108',
        abstract: 'PubMed abstract text',
        openAccessUrl: null,
        source: 'PubMed',
      },
    ],
    [
      {
        openAlexId: 'W2100001',
        title: 'L-PRF versus CTG in gingival recession',
        authors: ['Tunali M', 'Ozdemir H'],
        year: 2015,
        journal: 'Int J Periodontics Restorative Dent',
        doi: '10.11607/prd.2108',
        abstract: '',
        openAccessUrl: 'https://europepmc.org/articles/pmc12345?pdf=render',
        source: 'OpenAlex',
        citationCount: 84,
      },
    ]
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0].source, 'PubMed + OpenAlex');
  assert.equal(merged[0].pmid, '25600001');
  assert.equal(merged[0].openAlexId, 'W2100001');
  assert.equal(
    merged[0].openAccessUrl,
    'https://europepmc.org/articles/pmc12345?pdf=render'
  );
  assert.equal(merged[0].abstract, 'PubMed abstract text');
  assert.equal(merged[0].citationCount, 84);
});

test('normalizeEvidenceEntry strictly enforces "Not stated in text" on missing metrics and bias fields', () => {
  const entry = normalizeEvidenceEntry(
    {
      studyAuthorYear: 'Keceli et al., 2015',
      title: 'CAF + PRF vs CAF + CTG',
      clinicalOutcomes: {
        ppd_mm: 'No significant intergroup difference (p > 0.05)',
        cal_mm: '',
        bop_pct: 'N/A',
        ktw_mm: 'Not reported',
        rec_mm: 'Mean RC: 89.6% vs 79.9%',
        mbl_mm: undefined as unknown as string,
        summary_p_values: 'p = 0.032 for KTW',
        source_quote_or_page: 'Table 2, p. 412',
      },
      methodologicalBias: {
        examiner_blinding_and_calibration: 'Assessor blinded',
        sample_size_calculation: '',
        split_mouth_carryover_or_clustering: 'Parallel arm',
        smoking_stratification: 'N/A',
        dropouts_and_attrition: 'None',
      },
    },
    'test-1'
  );

  assert.equal(entry.doi, NOT_STATED);
  assert.equal(entry.caseDefinition, NOT_STATED);
  assert.equal(entry.clinicalOutcomes.cal_mm, NOT_STATED);
  assert.equal(entry.clinicalOutcomes.bop_pct, NOT_STATED);
  assert.equal(entry.clinicalOutcomes.ktw_mm, NOT_STATED);
  assert.equal(entry.clinicalOutcomes.mbl_mm, NOT_STATED);
  assert.equal(entry.clinicalOutcomes.source_quote_or_page, 'Table 2, p. 412');
  assert.equal(entry.methodologicalBias.sample_size_calculation, NOT_STATED);
  assert.equal(entry.methodologicalBias.smoking_stratification, NOT_STATED);
  assert.equal(entry.methodologicalBias.dropouts_and_attrition, NOT_STATED);
  assert.equal(
    entry.clinicalOutcomes.ppd_mm,
    'No significant intergroup difference (p > 0.05)'
  );
});

test('CSV, Markdown, RIS, and BibTeX exports generate valid formatted outputs', () => {
  const entry = normalizeEvidenceEntry(
    {
      id: 'e1',
      studyAuthorYear: 'Tunali et al., 2015',
      title: 'A clinical evaluation of L-PRF and CTG in multiple recessions',
      doi: '10.11607/prd.2108',
      studyDesignAndUnit: 'Split-mouth RCT; site-level & patient-level',
      caseDefinition: 'Miller Class I and II multiple adjacent recessions',
      sampleAndFollowUp: '20 patients (44 sites); 6 and 12 months',
      testVsControl: 'CAF + L-PRF membrane vs. CAF + CTG',
      clinicalOutcomes: {
        ppd_mm: '1.2 ± 0.4 mm vs 1.3 ± 0.5 mm (p > 0.05)',
        cal_mm: 'Gain 2.9 mm vs 3.0 mm (p = 0.72)',
        bop_pct: NOT_STATED,
        ktw_mm: '+0.6 mm vs +0.7 mm (p = 0.64)',
        rec_mm: 'Mean RC 76.6% vs 77.4% (p = 0.81)',
        mbl_mm: NOT_STATED,
        summary_p_values: 'Intergroup p > 0.05 across primary outcomes',
        source_quote_or_page: 'Table 2, p. 35',
      },
      methodologicalBias: {
        examiner_blinding_and_calibration: 'Single calibrated examiner',
        sample_size_calculation: NOT_STATED,
        split_mouth_carryover_or_clustering: 'Split-mouth design',
        smoking_stratification: 'Non-smokers only',
        dropouts_and_attrition: '0 dropouts',
      },
      thesisNote: 'Supports L-PRF non-inferiority for patient morbidity.',
    },
    'e1'
  );

  const csv = exportMatrixToCsv([entry]);
  assert.ok(csv.includes('ppd_mm'));
  assert.ok(csv.includes('source_quote_or_page'));
  assert.ok(csv.includes('Tunali et al., 2015'));

  const md = exportMatrixToMarkdown([entry]);
  assert.ok(md.includes('| Tunali et al., 2015 |'));

  const ris = exportReferencesToRis([entry], []);
  assert.ok(ris.includes('TY  - JOUR'));
  assert.ok(ris.includes('DO  - 10.11607/prd.2108'));
  assert.ok(ris.includes('ER  - '));

  const bib = exportReferencesToBibtex([entry], []);
  assert.ok(bib.includes('@article{'));
  assert.ok(bib.includes('doi = {10.11607/prd.2108}'));
});
