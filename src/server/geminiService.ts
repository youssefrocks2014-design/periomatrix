import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import type {
  EvidenceEntry,
  LiteratureRecord,
  PicoBreakdown,
  RelevanceLevel,
  StudyDesignFilter,
  SynthesisReport,
} from '../types/perio';
import {
  buildPubMedStudyDesignFilterClause,
  normalizeEvidenceEntry,
  NOT_STATED,
} from '../utils/perioLogic';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function extractFriendlyErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // not JSON
  }
  return raw;
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('high demand')
  );
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('503 Primary model timeout')), ms)
    ),
  ]);
}

async function generateContentResilient(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>
): Promise<GenerateContentResponse> {
  try {
    return await withTimeout(
      ai.models.generateContent({
        ...params,
        model: PRIMARY_MODEL,
      }),
      6500
    );
  } catch (err) {
    if (!isTransientError(err)) {
      throw new Error(extractFriendlyErrorMessage(err));
    }
    try {
      const fallbackConfig = params.config
        ? {
            ...params.config,
            thinkingConfig: undefined,
          }
        : undefined;
      return await ai.models.generateContent({
        ...params,
        config: fallbackConfig,
        model: FALLBACK_MODEL,
      });
    } catch (fallbackErr) {
      throw new Error(extractFriendlyErrorMessage(fallbackErr));
    }
  }
}

export async function generatePubMedQueryWithGemini(params: {
  picoQuestion: string;
  studyDesigns: StudyDesignFilter[];
  yearFrom: number;
  yearTo: number;
}): Promise<{
  query: string;
  openAlexKeywords: string;
  picoBreakdown: PicoBreakdown;
}> {
  const ai = getAiClient();
  const designClause = buildPubMedStudyDesignFilterClause(params.studyDesigns);
  const dateClause = `${params.yearFrom}/01/01:${params.yearTo}/12/31[dp]`;

  const prompt = [
    'Convert this Periodontology & Implantology clinical input (a PICO question, PECO question, or research/article title) into:',
    '1. A well-calibrated PubMed MeSH/Boolean search string.',
    '2. Clean OpenAlex filter keywords (4-8 concise clinical keywords without Boolean parentheses or [Mesh] tags).',
    `Clinical Input (PICO / PECO / Title): ${params.picoQuestion}`,
    `Selected Study Design Filter Clause to include in PubMed query (if non-empty): ${designClause || 'None'}`,
    `Required Date Range Clause to include in PubMed query: ${dateClause}`,
    'Rules:',
    '1. Identify official MeSH terms (e.g., "Gingival Recession"[Mesh], "Dental Implants"[Mesh], "Peri-Implantitis"[Mesh], "Platelet-Rich Fibrin"[Mesh], "Connective Tissue"[Mesh], "Periodontitis"[Mesh]) paired with concise [tiab] synonyms using OR inside parentheses.',
    '2. Keep the PubMed query focused on 2-3 core concept blocks (Population AND Intervention/Exposure, optionally AND Comparison if it is a direct comparator). Do NOT add extra procedure MeSH blocks like "Surgical Flaps"[Mesh] that overly narrow recall.',
    '3. Append the study design filter clause (if provided) and the exact date range clause using AND.',
    '4. Ensure balanced parentheses and valid PubMed E-utilities syntax.',
    '5. If the input is a short title rather than a full PICO sentence, infer the implicit Population, Intervention/Exposure, Comparison (if any, else "Not stated in input"), and Outcome.',
  ].join('\n');

  const response = await generateContentResilient(ai, {
    contents: prompt,
    config: {
      systemInstruction:
        'You are a Periodontology medical librarian specializing in systematic review PubMed MeSH search strategies and OpenAlex keyword mapping.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description:
              'Complete valid PubMed E-utilities Boolean query string with [Mesh], [tiab], study design filter, and [dp] date range.',
          },
          openAlexKeywords: {
            type: Type.STRING,
            description:
              'Clean space-separated keywords for OpenAlex /works search without brackets or Boolean operators.',
          },
          picoBreakdown: {
            type: Type.OBJECT,
            properties: {
              population: { type: Type.STRING },
              interventionOrExposure: { type: Type.STRING },
              comparison: { type: Type.STRING },
              outcome: { type: Type.STRING },
            },
            required: [
              'population',
              'interventionOrExposure',
              'comparison',
              'outcome',
            ],
          },
        },
        required: ['query', 'openAlexKeywords', 'picoBreakdown'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    query?: string;
    openAlexKeywords?: string;
    picoBreakdown?: PicoBreakdown;
  };

  if (!parsed.query) {
    throw new Error('Gemini returned an empty PubMed query.');
  }

  return {
    query: parsed.query.trim(),
    openAlexKeywords:
      parsed.openAlexKeywords?.trim() || params.picoQuestion.trim().slice(0, 120),
    picoBreakdown: parsed.picoBreakdown || {
      population: NOT_STATED,
      interventionOrExposure: NOT_STATED,
      comparison: NOT_STATED,
      outcome: NOT_STATED,
    },
  };
}

export async function classifyLiteratureWithGemini(params: {
  picoQuestion: string;
  studyDesigns: StudyDesignFilter[];
  records: LiteratureRecord[];
}): Promise<
  Array<{
    id: string;
    relevanceLabel: RelevanceLevel;
    relevanceReason: string;
    detectedDesign: string;
  }>
> {
  if (params.records.length === 0) return [];
  const ai = getAiClient();

  const compactPapers = params.records.map((r) => ({
    id: r.id,
    title: r.title,
    journal: r.journal,
    year: r.year,
    abstract: r.abstract ? r.abstract.slice(0, 1200) : 'No abstract available',
  }));

  const response = await generateContentResilient(ai, {
    contents: [
      `Target Research Question: ${params.picoQuestion}`,
      `Target Study Designs: ${params.studyDesigns.join(', ') || 'Any clinical study'}`,
      `Evaluate the following ${compactPapers.length} real fetched papers and classify each by relevance and detected study design:`,
      JSON.stringify(compactPapers),
    ].join('\n\n'),
    config: {
      systemInstruction:
        'You are a Periodontology systematic review screener. Classify each paper strictly from its provided title and abstract. Do not invent details.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            relevanceLabel: {
              type: Type.STRING,
              description:
                'Must be exactly one of: "High Relevance", "Moderate Relevance", "Low Relevance"',
            },
            relevanceReason: {
              type: Type.STRING,
              description: 'Concise 1-sentence rationale referencing the PICO fit.',
            },
            detectedDesign: {
              type: Type.STRING,
              description:
                'Detected design e.g. "RCT", "Split-Mouth RCT", "Systematic Review", "Cohort", "Case-Control", "Case Series", "Preclinical/Animal", or "Unclear"',
            },
          },
          required: ['id', 'relevanceLabel', 'relevanceReason', 'detectedDesign'],
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '[]').trim()) as Array<{
    id: string;
    relevanceLabel: string;
    relevanceReason: string;
    detectedDesign: string;
  }>;

  const validLabels = new Set<RelevanceLevel>([
    'High Relevance',
    'Moderate Relevance',
    'Low Relevance',
  ]);

  return parsed.map((item) => ({
    id: item.id,
    relevanceLabel: validLabels.has(item.relevanceLabel as RelevanceLevel)
      ? (item.relevanceLabel as RelevanceLevel)
      : 'Moderate Relevance',
    relevanceReason: item.relevanceReason?.trim() || 'Evaluated from title/abstract.',
    detectedDesign: item.detectedDesign?.trim() || 'Unclear',
  }));
}

export async function extractEvidenceWithGemini(params: {
  fileName?: string;
  mimeType?: string;
  base64Data?: string;
  pastedText?: string;
  researchContext?: string;
  entryId: string;
}): Promise<EvidenceEntry> {
  const ai = getAiClient();

  const systemInstruction = [
    'You are a Periodontology & Implantology systematic review data extractor.',
    'Extract structured clinical trial or observational study data strictly from the provided paper.',
    `CRITICAL ANTI-HALLUCINATION RULE: If any variable, measurement, classification, blinding/calibration detail, sample-size calculation, smoking stratification, p-value, or outcome (ppd_mm, cal_mm, bop_pct, ktw_mm, rec_mm, mbl_mm) is missing or not explicitly reported in the provided text/PDF, you MUST output exactly "${NOT_STATED}" for that field. NEVER extrapolate, estimate, or invent statistics.`,
    'Capture exact numbers, standard deviations, units (mm, %), follow-up windows, and reported p-values verbatim where present, and cite the exact Table/Page/Section in source_quote_or_page.',
  ].join('\n');

  const extractionPrompt = [
    params.researchContext
      ? `Thesis Research Context: ${params.researchContext}`
      : 'Thesis Research Context: Periodontology & Implantology Evidence Synthesis',
    'Extract one structured JSON record with strict separation between pure clinical outcomes and methodological risk-of-bias appraisal:',
    '- studyAuthorYear: First author surname + "et al., Year" (or single author + ", Year")',
    '- title: Full paper title',
    '- doi: DOI string if stated, otherwise "Not stated in text"',
    '- studyDesignAndUnit: Split-mouth vs. Parallel vs. Cohort; explicitly state unit of analysis (Patient-level vs Site-level vs Implant-level)',
    '- caseDefinition: Exact diagnostic criteria/classification used (e.g. 2017 EFP/AAP Staging & Grading, Cairo RT1/RT2, Miller Class I/II, 2018 Peri-implantitis definition)',
    '- sampleAndFollowUp: Enrolled/analyzed patients, sites/implants, and exact follow-up windows',
    '- testVsControl: Detailed description of Test intervention vs Control/Comparator protocol',
    '- clinicalOutcomes: Explicit fields:',
    '  * ppd_mm: Probing Pocket Depth values in mm',
    '  * cal_mm: Clinical Attachment Level values/gain in mm',
    '  * bop_pct: Bleeding on Probing percentage (%)',
    '  * ktw_mm: Keratinized Tissue Width values/gain in mm',
    '  * rec_mm: Gingival Recession depth/root coverage (mm / MRC% / CRC%)',
    '  * mbl_mm: Radiographic Marginal Bone Level / loss in mm',
    '  * summary_p_values: Key intergroup/intragroup p-values',
    '  * source_quote_or_page: Exact Table, Figure, or Page reference / verbatim short snippet verifying the numbers',
    '- methodologicalBias: Separate risk-of-bias appraisal fields:',
    '  * examiner_blinding_and_calibration: Assessor/surgeon masking and kappa/ICC calibration',
    '  * sample_size_calculation: A priori power calculation details',
    '  * split_mouth_carryover_or_clustering: Split-mouth carryover risk or site-level clustering adjustment (e.g. GEE/mixed-model)',
    '  * smoking_stratification: Inclusion/exclusion or subgroup stratification of smokers',
    '  * dropouts_and_attrition: Attrition counts and intention-to-treat vs per-protocol handling',
    '- thesisNote: 1-2 sentence critical appraisal note for a Periodontology Master’s thesis',
  ].join('\n');

  const parts: Array<
    { inlineData: { mimeType: string; data: string } } | { text: string }
  > = [];

  if (params.base64Data && params.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.base64Data,
      },
    });
    parts.push({ text: extractionPrompt });
  } else if (params.pastedText) {
    parts.push({
      text: `${extractionPrompt}\n\n--- PAPER TEXT START ---\n${params.pastedText}\n--- PAPER TEXT END ---`,
    });
  } else {
    throw new Error('Provide either a PDF file or pasted paper text.');
  }

  const response = await generateContentResilient(ai, {
    contents: { parts },
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          studyAuthorYear: { type: Type.STRING },
          title: { type: Type.STRING },
          doi: { type: Type.STRING },
          studyDesignAndUnit: { type: Type.STRING },
          caseDefinition: { type: Type.STRING },
          sampleAndFollowUp: { type: Type.STRING },
          testVsControl: { type: Type.STRING },
          clinicalOutcomes: {
            type: Type.OBJECT,
            properties: {
              ppd_mm: { type: Type.STRING },
              cal_mm: { type: Type.STRING },
              bop_pct: { type: Type.STRING },
              ktw_mm: { type: Type.STRING },
              rec_mm: { type: Type.STRING },
              mbl_mm: { type: Type.STRING },
              summary_p_values: { type: Type.STRING },
              source_quote_or_page: { type: Type.STRING },
            },
            required: [
              'ppd_mm',
              'cal_mm',
              'bop_pct',
              'ktw_mm',
              'rec_mm',
              'mbl_mm',
              'summary_p_values',
              'source_quote_or_page',
            ],
          },
          methodologicalBias: {
            type: Type.OBJECT,
            properties: {
              examiner_blinding_and_calibration: { type: Type.STRING },
              sample_size_calculation: { type: Type.STRING },
              split_mouth_carryover_or_clustering: { type: Type.STRING },
              smoking_stratification: { type: Type.STRING },
              dropouts_and_attrition: { type: Type.STRING },
            },
            required: [
              'examiner_blinding_and_calibration',
              'sample_size_calculation',
              'split_mouth_carryover_or_clustering',
              'smoking_stratification',
              'dropouts_and_attrition',
            ],
          },
          thesisNote: { type: Type.STRING },
        },
        required: [
          'studyAuthorYear',
          'title',
          'doi',
          'studyDesignAndUnit',
          'caseDefinition',
          'sampleAndFollowUp',
          'testVsControl',
          'clinicalOutcomes',
          'methodologicalBias',
          'thesisNote',
        ],
      },
    },
  });

  const rawParsed = JSON.parse((response.text ?? '{}').trim()) as Partial<EvidenceEntry>;
  return normalizeEvidenceEntry(
    {
      ...rawParsed,
      id: params.entryId,
      sourceFileName: params.fileName,
    },
    params.entryId
  );
}

export async function synthesizeEvidenceWithGemini(params: {
  entries: EvidenceEntry[];
  researchQuestion?: string;
}): Promise<SynthesisReport> {
  if (params.entries.length === 0) {
    throw new Error('At least one extracted study is required for synthesis.');
  }
  const ai = getAiClient();

  const prompt = [
    params.researchQuestion
      ? `Master's Thesis Research Question: ${params.researchQuestion}`
      : 'Master’s Thesis Periodontology & Implantology Evidence Matrix Synthesis',
    'Analyze these extracted studies strictly based on their reported data:',
    JSON.stringify(params.entries),
    'Generate:',
    '1. consensusPoints: 3-4 concise synthesis bullets noting agreement across studies, citing [Author, Year].',
    '2. contradictions: Specific clinical/statistical disagreements between studies, explicitly explaining *why* they conflict (e.g., follow-up duration, case definition such as 2017 EFP/AAP vs Miller/Cairo, smoking inclusion/exclusion, unit of analysis patient vs site-level, membrane preparation or graft thickness).',
    '3. literatureReviewOutline: A 4-section bulleted Master’s thesis Literature Review outline using [Author, Year] citation placeholders.',
  ].join('\n\n');

  const response = await generateContentResilient(ai, {
    contents: prompt,
    config: {
      systemInstruction:
        'You are a Periodontology Master’s thesis advisor. Ground every claim strictly in the supplied evidence matrix and cite using [Author, Year] brackets.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          consensusPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          contradictions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                conflictSummary: { type: Type.STRING },
                methodologicalDrivers: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['topic', 'conflictSummary', 'methodologicalDrivers'],
            },
          },
          literatureReviewOutline: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sectionTitle: { type: Type.STRING },
                bullets: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['sectionTitle', 'bullets'],
            },
          },
        },
        required: [
          'consensusPoints',
          'contradictions',
          'literatureReviewOutline',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as SynthesisReport;
  return {
    consensusPoints: parsed.consensusPoints || [],
    contradictions: parsed.contradictions || [],
    literatureReviewOutline: parsed.literatureReviewOutline || [],
  };
}
