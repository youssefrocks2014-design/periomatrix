import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { searchLiteratureCombined } from './src/server/literatureApis';
import {
  classifyLiteratureWithGemini,
  extractEvidenceWithGemini,
  generatePubMedQueryWithGemini,
  synthesizeEvidenceWithGemini,
} from './src/server/geminiService';
import type { EvidenceEntry, StudyDesignFilter } from './src/types/perio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '45mb' }));

  app.get('/api/health', (_req, res) => {
    const key = process.env.GEMINI_API_KEY;
    const geminiConfigured = Boolean(key && key.trim() && key !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, geminiConfigured });
  });

  // 1. Convert PICO/PECO research question or title -> editable PubMed MeSH/Boolean query + OpenAlex keywords
  app.post('/api/pubmed-query', async (req, res) => {
    try {
      const { picoQuestion, studyDesigns, yearFrom, yearTo } = req.body as {
        picoQuestion?: string;
        studyDesigns?: StudyDesignFilter[];
        yearFrom?: number;
        yearTo?: number;
      };

      if (!picoQuestion || !picoQuestion.trim()) {
        res.status(400).json({
          error: 'Please enter a PICO, PECO, or research title.',
        });
        return;
      }

      const from = Number(yearFrom) || 2015;
      const to = Number(yearTo) || new Date().getFullYear();
      const designs = Array.isArray(studyDesigns) ? studyDesigns : [];

      const result = await generatePubMedQueryWithGemini({
        picoQuestion: picoQuestion.trim(),
        studyDesigns: designs,
        yearFrom: from,
        yearTo: to,
      });

      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate PubMed query.';
      res.status(500).json({ error: message });
    }
  });

  // 2. Fetch real results from PubMed E-utilities + OpenAlex & classify with Gemini
  app.post('/api/literature-search', async (req, res) => {
    try {
      const {
        query,
        openAlexKeywords,
        picoQuestion,
        studyDesigns,
        yearFrom,
        yearTo,
        maxResults,
      } = req.body as {
        query?: string;
        openAlexKeywords?: string;
        picoQuestion?: string;
        studyDesigns?: StudyDesignFilter[];
        yearFrom?: number;
        yearTo?: number;
        maxResults?: number;
      };

      if (!query || !query.trim()) {
        res.status(400).json({
          error: 'PubMed Boolean search string cannot be empty.',
        });
        return;
      }

      const from = Number(yearFrom) || 2015;
      const to = Number(yearTo) || new Date().getFullYear();
      const designs = Array.isArray(studyDesigns) ? studyDesigns : [];

      const searchResult = await searchLiteratureCombined({
        pubmedQuery: query.trim(),
        openAlexKeywords: openAlexKeywords?.trim(),
        picoQuestion: (picoQuestion || query).trim(),
        studyDesigns: designs,
        yearFrom: from,
        yearTo: to,
        maxResultsPerSource: Math.min(Math.max(Number(maxResults) || 10, 3), 20),
      });

      let records = searchResult.records;
      const warnings = [...searchResult.warnings];

      if (records.length > 0) {
        try {
          const classifications = await classifyLiteratureWithGemini({
            picoQuestion: (picoQuestion || query).trim(),
            studyDesigns: designs,
            records,
          });
          const byId = new Map(classifications.map((c) => [c.id, c]));
          records = records.map((rec) => {
            const cls = byId.get(rec.id);
            if (!cls) return rec;
            return {
              ...rec,
              relevanceLabel: cls.relevanceLabel,
              relevanceReason: cls.relevanceReason,
              detectedDesign: cls.detectedDesign,
            };
          });
        } catch (aiErr) {
          warnings.push(
            aiErr instanceof Error
              ? `Relevance scoring unavailable: ${aiErr.message}`
              : 'Relevance scoring unavailable.'
          );
        }
      }

      res.json({
        records,
        pubmedTotal: searchResult.pubmedTotal,
        openAlexTotal: searchResult.openAlexTotal,
        openAlexRateLimited: searchResult.openAlexRateLimited,
        openAlexQueryUsed: searchResult.openAlexQueryUsed,
        warnings,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Literature search failed.';
      res.status(500).json({ error: message });
    }
  });

  // 3. Extract structured Periodontology data from a single PDF or pasted text
  app.post('/api/extract-pdf', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, pastedText, researchContext, entryId } =
        req.body as {
          fileName?: string;
          mimeType?: string;
          base64Data?: string;
          pastedText?: string;
          researchContext?: string;
          entryId?: string;
        };

      if (base64Data) {
        if (mimeType !== 'application/pdf') {
          res.status(400).json({ error: 'Only application/pdf uploads are supported.' });
          return;
        }
        if (base64Data.length > 42 * 1024 * 1024) {
          res.status(413).json({ error: 'PDF payload exceeds maximum size (30 MB).' });
          return;
        }
      } else if (!pastedText || pastedText.trim().length < 30) {
        res.status(400).json({
          error: 'Upload a PDF file or paste at least 30 characters of study text.',
        });
        return;
      }

      const id =
        entryId ||
        `study-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const entry = await extractEvidenceWithGemini({
        fileName,
        mimeType,
        base64Data,
        pastedText: pastedText?.trim(),
        researchContext,
        entryId: id,
      });

      res.json({ entry });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Evidence extraction failed.';
      res.status(500).json({ error: message });
    }
  });

  // 4. Synthesize Consensus vs. Contradictions & Bulleted Literature Review Outline
  app.post('/api/synthesize-evidence', async (req, res) => {
    try {
      const { entries, researchQuestion } = req.body as {
        entries?: EvidenceEntry[];
        researchQuestion?: string;
      };

      if (!Array.isArray(entries) || entries.length === 0) {
        res.status(400).json({
          error: 'Extract at least one study before generating synthesis.',
        });
        return;
      }

      const synthesis = await synthesizeEvidenceWithGemini({
        entries,
        researchQuestion,
      });

      res.json({ synthesis });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Synthesis generation failed.';
      res.status(500).json({ error: message });
    }
  });

  // Vite middleware in dev; static dist serving in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PerioMatrix server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PerioMatrix server:', err);
  process.exit(1);
});
