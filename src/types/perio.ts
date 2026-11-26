export type ActiveTab = 'triage' | 'matrix';

export type StudyDesignFilter =
  | 'Systematic Review / Meta-Analysis'
  | 'RCT'
  | 'Cohort / Case-Control';

export type ExclusionReason =
  | 'Wrong population/condition'
  | 'Wrong study design'
  | 'Wrong intervention/comparator'
  | 'Insufficient follow-up'
  | 'In vitro / animal only'
  | 'Wrong outcome'
  | 'Duplicate'
  | 'Full text unavailable';

export type TriageStatus = 'pending' | 'included' | 'maybe' | 'excluded';

export type RelevanceLevel =
  | 'High Relevance'
  | 'Moderate Relevance'
  | 'Low Relevance'
  | 'Unclassified';

export interface LiteratureRecord {
  id: string;
  pmid?: string;
  openAlexId?: string;
  title: string;
  authors: string[];
  year: number | null;
  journal: string;
  doi: string | null;
  abstract: string;
  openAccessUrl: string | null;
  source: 'PubMed' | 'OpenAlex' | 'PubMed + OpenAlex';
  relevanceLabel: RelevanceLevel;
  relevanceReason: string;
  detectedDesign: string;
  triageStatus: TriageStatus;
  exclusionReason?: ExclusionReason;
  citationCount?: number;
}

export interface PrismaCounts {
  identified: number;
  screened: number;
  pending: number;
  included: number;
  maybe: number;
  excluded: number;
  exclusionBreakdown: Record<string, number>;
}

export interface ClinicalOutcomes {
  ppd_mm: string;
  cal_mm: string;
  bop_pct: string;
  ktw_mm: string;
  rec_mm: string;
  mbl_mm: string;
  summary_p_values: string;
  source_quote_or_page: string;
}

export interface MethodologicalBias {
  examiner_blinding_and_calibration: string;
  sample_size_calculation: string;
  split_mouth_carryover_or_clustering: string;
  smoking_stratification: string;
  dropouts_and_attrition: string;
}

export interface EvidenceEntry {
  id: string;
  sourceFileName?: string;
  studyAuthorYear: string;
  title: string;
  doi: string;
  studyDesignAndUnit: string;
  caseDefinition: string;
  sampleAndFollowUp: string;
  testVsControl: string;
  clinicalOutcomes: ClinicalOutcomes;
  methodologicalBias: MethodologicalBias;
  thesisNote: string;
}

export interface ContradictionItem {
  topic: string;
  conflictSummary: string;
  methodologicalDrivers: string[];
}

export interface OutlineSection {
  sectionTitle: string;
  bullets: string[];
}

export interface SynthesisReport {
  consensusPoints: string[];
  contradictions: ContradictionItem[];
  literatureReviewOutline: OutlineSection[];
}

export interface PicoBreakdown {
  population: string;
  interventionOrExposure: string;
  comparison: string;
  outcome: string;
}
