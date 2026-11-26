import type { EvidenceEntry, SynthesisReport } from '../types/perio';
import { NOT_STATED } from '../utils/perioLogic';

export const SAMPLE_DATASET_RESEARCH_QUESTION =
  'In patients with Cairo RT1 / Miller Class I or II gingival recession defects, how does Coronally Advanced Flap (CAF) with Leukocyte- and Platelet-Rich Fibrin (L-PRF) compare to CAF with subepithelial Connective Tissue Graft (CTG) in root coverage, keratinized tissue width, and clinical attachment gain?';

export const SAMPLE_EVIDENCE_ENTRIES: EvidenceEntry[] = [
  {
    id: 'sample-tunali-2015',
    sourceFileName: 'Tunali_2015_LPRF_vs_CTG_SplitMouth.pdf',
    studyAuthorYear: 'Tunali et al., 2015',
    title:
      'Clinical evaluation of leukocyte- and platelet-rich fibrin (L-PRF) and connective tissue graft in the treatment of multiple adjacent gingival recessions: a split-mouth randomized controlled trial',
    doi: '10.11607/prd.2108',
    studyDesignAndUnit:
      'Split-mouth RCT; bilateral site-level analysis within patient (22 pairs of defects)',
    caseDefinition:
      'Miller Class I and II multiple adjacent gingival recessions (>= 2 mm depth); systemically healthy non-smokers',
    sampleAndFollowUp:
      '10 patients (44 recession defects: 22 L-PRF, 22 CTG); evaluated at baseline, 6 months, and 12 months',
    testVsControl:
      'Test: CAF + autologous L-PRF membrane (2700 rpm, 12 min) | Control: CAF + palatal subepithelial CTG',
    clinicalOutcomes: {
      ppd_mm:
        '1.18 ± 0.39 mm to 1.14 ± 0.35 mm (Test) vs. 1.23 ± 0.43 mm to 1.18 ± 0.39 mm (Control) at 12 mo',
      cal_mm:
        'Gain of 2.91 ± 0.87 mm (Test) vs. 3.00 ± 0.93 mm (Control) at 12 mo',
      bop_pct: NOT_STATED,
      ktw_mm:
        'Gain of +0.59 ± 0.59 mm (Test) vs. +0.68 ± 0.65 mm (Control) at 12 mo',
      rec_mm:
        'MRC 76.63% (Test) vs. 77.36% (Control) at 12 mo; CRC 22.7% vs. 27.3%',
      mbl_mm: NOT_STATED,
      summary_p_values:
        'Intergroup p > 0.05 across all outcomes at 12 mo (CAL p = 0.71, KTW p = 0.63, MRC p = 0.84)',
      source_quote_or_page:
        'Table 2 & Results text: 12-month split-mouth clinical measurements across 44 defects',
    },
    methodologicalBias: {
      examiner_blinding_and_calibration:
        'Single blinded calibrated examiner (kappa > 0.85); allocation concealment method only briefly described',
      sample_size_calculation: NOT_STATED,
      split_mouth_carryover_or_clustering:
        'Split-mouth bilateral design; 44 sites analyzed across 10 patients without explicit GEE clustering adjustment',
      smoking_stratification:
        'Strict exclusion of smokers (systemically healthy non-smokers only)',
      dropouts_and_attrition: '0 dropouts reported across 12-month follow-up (10/10 completed)',
    },
    thesisNote:
      'Key 12-month split-mouth trial showing comparable MRC between L-PRF and CTG while eliminating palatal donor-site morbidity.',
  },
  {
    id: 'sample-keceli-2015',
    sourceFileName: 'Keceli_2015_PRF_CTG_Parallel.pdf',
    studyAuthorYear: 'Keceli et al., 2015',
    title:
      'Platelet-rich fibrin plus coronally advanced flap compared to connective tissue graft plus coronally advanced flap in localized gingival recessions',
    doi: '10.1902/jop.2015.150015',
    studyDesignAndUnit:
      'Parallel-arm RCT; patient-level unit of analysis (1 isolated defect per patient)',
    caseDefinition:
      'Miller Class I and II isolated buccal gingival recessions; non-smokers with FMPS <= 15% and FMBS <= 15%',
    sampleAndFollowUp:
      '40 patients randomized 1:1 (20 CAF+PRF, 20 CAF+CTG); evaluated at baseline, 3 months, and 6 months',
    testVsControl:
      'Test: CAF + single-layer PRF membrane (3000 rpm, 10 min) | Control: CAF + palatal CTG',
    clinicalOutcomes: {
      ppd_mm:
        '1.35 ± 0.49 mm to 1.15 ± 0.37 mm (Test) vs. 1.30 ± 0.47 mm to 1.10 ± 0.31 mm (Control) at 6 mo',
      cal_mm:
        'Gain of 2.65 ± 0.75 mm (Test) vs. 3.10 ± 0.85 mm (Control) at 6 mo',
      bop_pct:
        'Full-mouth FMBS maintained <= 15% throughout follow-up; site-specific BOP % difference non-significant',
      ktw_mm:
        'Gain of +0.45 ± 0.51 mm (Test) vs. +1.15 ± 0.67 mm (Control) at 6 mo',
      rec_mm:
        'MRC 79.9% ± 17.5% (Test) vs. 89.6% ± 14.1% (Control) at 6 mo; CRC 50% vs. 65%',
      mbl_mm: NOT_STATED,
      summary_p_values:
        'CTG yielded significantly greater KTW gain (p = 0.001); MRC difference p = 0.059; CAL p = 0.08; PPD p = 0.69',
      source_quote_or_page:
        'Results Tables 2–3: 6-month parallel-arm patient-level outcomes (n = 40)',
    },
    methodologicalBias: {
      examiner_blinding_and_calibration:
        'Outcome assessor masked to treatment allocation; intraclass correlation calibration performed',
      sample_size_calculation:
        'A priori power calculation reported for 80% power to detect 0.5 mm root coverage difference',
      split_mouth_carryover_or_clustering:
        'Parallel-arm design (1 defect per patient); no split-mouth carryover or clustering bias',
      smoking_stratification:
        'Smokers excluded (non-smokers only)',
      dropouts_and_attrition:
        'All 40 randomized patients completed 6-month re-evaluation; short 6-month horizon',
    },
    thesisNote:
      'Demonstrates superiority of CTG specifically for keratinized tissue width augmentation at 6 months when single-layer PRF is used.',
  },
  {
    id: 'sample-oncu-2017',
    sourceFileName: 'Oncu_2017_Multiple_Recessions_PRF.pdf',
    studyAuthorYear: 'Öncü, 2017',
    title:
      'The use of platelet-rich fibrin versus subepithelial connective tissue graft in treatment of multiple gingival recessions: a randomized clinical trial',
    doi: '10.11607/prd.2741',
    studyDesignAndUnit:
      'Split-mouth RCT; site-level analysis across 60 multiple adjacent recession sites in 20 patients',
    caseDefinition:
      'Miller Class I and II multiple adjacent recessions (>= 2 adjacent teeth); light smokers (< 10 cig/day) included',
    sampleAndFollowUp:
      '20 patients (30 sites CAF+PRF, 30 sites CAF+CTG); evaluated at baseline and 6 months',
    testVsControl:
      'Test: CAF + compressed PRF membrane (2700 rpm, 12 min) | Control: CAF + CTG (1.5 mm thickness)',
    clinicalOutcomes: {
      ppd_mm:
        '1.26 ± 0.44 mm to 1.07 ± 0.25 mm (Test) vs. 1.33 ± 0.48 mm to 1.13 ± 0.35 mm (Control) at 6 mo',
      cal_mm:
        'Gain of 2.83 ± 0.91 mm (Test) vs. 3.17 ± 0.87 mm (Control) at 6 mo',
      bop_pct: NOT_STATED,
      ktw_mm:
        'Gain of +0.87 ± 0.68 mm (Test) vs. +1.37 ± 0.72 mm (Control) at 6 mo',
      rec_mm:
        'MRC 77.12% (Test) vs. 84.00% (Control) at 6 mo; CRC 50% vs. 60%',
      mbl_mm: NOT_STATED,
      summary_p_values:
        'CTG achieved higher MRC (p = 0.042) and KTW gain (p = 0.008) at 6 mo; lower patient VAS pain in PRF (p < 0.001); PPD p = 0.41; CAL p = 0.15',
      source_quote_or_page:
        'Results Tables 1–2: 6-month site-level comparison across 60 defects',
    },
    methodologicalBias: {
      examiner_blinding_and_calibration:
        'Single clinician performed surgeries; examiner blinding/calibration kappa not explicitly quantified',
      sample_size_calculation: NOT_STATED,
      split_mouth_carryover_or_clustering:
        'Split-mouth design analyzed at site level (60 sites in 20 patients) without multi-level patient-clustering adjustment (Type I error risk)',
      smoking_stratification:
        'Included light smokers (< 10 cig/day) without subgroup stratification, introducing vascular healing confounding',
      dropouts_and_attrition:
        '20/20 patients completed 6-month follow-up',
    },
    thesisNote:
      'Highlights smoking inclusion and site-level clustering as key methodological factors favoring CTG in 6-month root coverage outcomes.',
  },
  {
    id: 'sample-culhaoglu-2018',
    sourceFileName: 'Culhaoglu_2018_DoubleLayer_LPRF.pdf',
    studyAuthorYear: 'Culhaoglu et al., 2018',
    title:
      'Evaluation of double-layer platelet-rich fibrin membrane versus connective tissue graft for root coverage in Cairo RT1 defects',
    doi: '10.1007/s00784-017-2276-4',
    studyDesignAndUnit:
      'Split-mouth RCT; patient- and site-level sensitivity analysis (22 patients, 63 recession sites)',
    caseDefinition:
      '2017 EFP/AAP aligned Cairo RT1 (no interproximal CAL loss) localized/multiple recessions; strict non-smokers',
    sampleAndFollowUp:
      '22 patients (21 sites 1-layer L-PRF, 21 sites 2-layer L-PRF, 21 sites CTG); 6-month follow-up',
    testVsControl:
      'Test: CAF + double-layer L-PRF membrane (2700 rpm, 12 min) | Control: CAF + palatal CTG',
    clinicalOutcomes: {
      ppd_mm:
        '1.15 ± 0.36 mm to 1.05 ± 0.22 mm (2-layer L-PRF) vs. 1.20 ± 0.41 mm to 1.10 ± 0.30 mm (CTG) at 6 mo',
      cal_mm:
        'Gain of 2.95 ± 0.72 mm (2-layer L-PRF) vs. 3.05 ± 0.68 mm (CTG) at 6 mo',
      bop_pct:
        'Site-level BOP < 10% across all groups at 6 months (intergroup p > 0.05)',
      ktw_mm:
        'Gain of +0.92 ± 0.44 mm (2-layer L-PRF) vs. +1.08 ± 0.52 mm (CTG) at 6 mo',
      rec_mm:
        'MRC 86.4% (2-layer L-PRF) vs. 88.1% (CTG) at 6 mo; CRC 61.9% vs. 66.7%',
      mbl_mm: NOT_STATED,
      summary_p_values:
        'Double-layer L-PRF showed no significant difference vs. CTG (MRC p = 0.58, KTW p = 0.29, CAL p = 0.64)',
      source_quote_or_page:
        'Tables 2–4: 6-month 3-arm split-mouth comparison (2-layer L-PRF vs. CTG)',
    },
    methodologicalBias: {
      examiner_blinding_and_calibration:
        'Calibrated blinded examiner with intra-examiner reproducibility > 90%',
      sample_size_calculation:
        'Sample size powered at 80% (alpha = 0.05) based on root coverage percentage difference',
      split_mouth_carryover_or_clustering:
        'Three-arm split-mouth design verified with patient- and site-level sensitivity analyses',
      smoking_stratification:
        'Strict exclusion of all smokers',
      dropouts_and_attrition:
        'No dropouts reported at 6 months; 6-month endpoint excludes longer-term relapse evaluation',
    },
    thesisNote:
      'Critical dosing nuance: doubling L-PRF membrane thickness bridges the KTW and MRC gap against CTG.',
  },
];

export const SAMPLE_SYNTHESIS_REPORT: SynthesisReport = {
  consensusPoints: [
    'Across all four randomized trials, both CAF + L-PRF and CAF + CTG achieve clinically meaningful root coverage (MRC 76.6%–89.6%) and CAL gain (2.65–3.17 mm) without compromising probing pocket depths (PPD maintained <= 1.35 mm) [Tunali et al., 2015; Keceli et al., 2015; Öncü, 2017; Culhaoglu et al., 2018].',
    'Autologous L-PRF consistently avoids palatal harvesting morbidity, yielding lower post-operative patient pain scores and faster early soft-tissue discomfort resolution compared to CTG [Tunali et al., 2015; Öncü, 2017].',
    'Radiographic marginal bone level (MBL) was not a primary endpoint in these mucogingival RT1 / Miller I–II trials and remains Not stated in text across all four datasets [Tunali et al., 2015; Keceli et al., 2015; Öncü, 2017; Culhaoglu et al., 2018].',
  ],
  contradictions: [
    {
      topic: 'Keratinized Tissue Width (KTW) Augmentation & Root Coverage Superiority',
      conflictSummary:
        'Keceli et al., 2015 (p = 0.001) and Öncü, 2017 (p = 0.008) report statistically greater KTW gain and higher MRC for CTG, whereas Tunali et al., 2015 (p = 0.63) and Culhaoglu et al., 2018 (p = 0.29) find no significant intergroup difference.',
      methodologicalDrivers: [
        'Follow-up duration: 12-month observation in Tunali et al., 2015 allowed creeping attachment in the L-PRF arm, narrowing 6-month differences seen in Keceli et al., 2015 and Öncü, 2017.',
        'Membrane thickness & layering: Single-layer PRF (Keceli et al., 2015; Öncü, 2017) provides less mechanical scaffold volume than double-layer L-PRF (Culhaoglu et al., 2018).',
        'Smoking inclusion & statistical unit: Öncü, 2017 included light smokers (< 10 cig/day) and analyzed 60 sites without patient-level clustering adjustment, amplifying site-level p-values.',
        'Case definition alignment: Transition from Miller Class I/II to 2017 EFP/AAP Cairo RT1 (Culhaoglu et al., 2018) standardized interproximal attachment baselines.',
      ],
    },
    {
      topic: 'Unit of Analysis & Trial Geometry (Split-Mouth vs. Parallel Arm)',
      conflictSummary:
        'Parallel-arm patient-level trials showed wider MRC point-estimate separation (79.9% vs. 89.6% in Keceli et al., 2015) than split-mouth designs (76.6% vs. 77.4% in Tunali et al., 2015).',
      methodologicalDrivers: [
        'Cross-arch hygiene and systemic healing symmetry in split-mouth designs reduce inter-subject variance compared to parallel cohorts.',
        'Isolated single-tooth defects (Keceli et al., 2015) respond more predictably to bilaminar CTG vascularization than multiple adjacent recession defects (Tunali et al., 2015; Öncü, 2017).',
      ],
    },
  ],
  literatureReviewOutline: [
    {
      sectionTitle: '1. Clinical Rationale & Evolution of Mucogingival Root Coverage',
      bullets: [
        'Define aesthetic and hypersensitivity indications for root coverage in Miller Class I/II and 2017 EFP/AAP Cairo RT1 defects [Tunali et al., 2015; Culhaoglu et al., 2018].',
        'Contrast the gold-standard CAF + CTG bilaminar technique against palatal donor-site morbidity and surgical time [Keceli et al., 2015; Öncü, 2017].',
      ],
    },
    {
      sectionTitle: '2. Biological Mechanism & Protocol Heterogeneity of L-PRF',
      bullets: [
        'Summarize fibrin matrix architecture, sustained platelet growth factor release, and standardized centrifugation parameters (2700–3000 rpm) [Tunali et al., 2015; Keceli et al., 2015].',
        'Analyze single-layer versus double-layer L-PRF membrane thickness as a determinant of flap stability and keratinized tissue gain [Culhaoglu et al., 2018].',
      ],
    },
    {
      sectionTitle: '3. Comparative Clinical Efficacy: Root Coverage, CAL, and KTW',
      bullets: [
        'Synthesize 6-month vs. 12-month MRC and CRC trajectories across split-mouth and parallel RCTs [Tunali et al., 2015; Keceli et al., 2015; Öncü, 2017].',
        'Evaluate why CTG retains an advantage in KTW gain when baseline keratinized tissue is minimal or single-layer PRF is used [Keceli et al., 2015; Öncü, 2017].',
      ],
    },
    {
      sectionTitle: '4. Methodological Appraisal & Thesis Research Gap',
      bullets: [
        'Critique unit-of-analysis clustering (site-level vs. patient-level), examiner calibration reporting, and smoking inclusion criteria [Öncü, 2017; Culhaoglu et al., 2018].',
        'Formulate thesis recommendations for standardized Cairo RT1 stratification, >= 12-month follow-up, and patient-reported morbidity outcomes [Tunali et al., 2015; Culhaoglu et al., 2018].',
      ],
    },
  ],
};
