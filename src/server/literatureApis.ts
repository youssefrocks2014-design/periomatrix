import {
  mergePubMedAndOpenAlex,
  normalizeDoi,
  type RawExternalPaper,
} from '../utils/perioLogic';
import type { LiteratureRecord, StudyDesignFilter } from '../types/perio';

function getNcbiParams(): { tool: string; email: string } {
  return {
    tool: process.env.NCBI_TOOL?.trim() || 'PerioMatrix',
    email:
      process.env.NCBI_EMAIL?.trim() ||
      'periomatrix-research@users.noreply.github.com',
  };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function stripInnerXml(fragment: string): string {
  return decodeXmlEntities(fragment.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFirstTag(xml: string, tagName: string): string {
  const regex = new RegExp(
    `<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,
    'i'
  );
  const match = xml.match(regex);
  return match ? stripInnerXml(match[1]) : '';
}

export function parsePubMedXml(xml: string): RawExternalPaper[] {
  const articles = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g) || [];
  const results: RawExternalPaper[] = [];

  for (const articleXml of articles) {
    const pmid = extractFirstTag(articleXml, 'PMID');
    const title = extractFirstTag(articleXml, 'ArticleTitle');
    if (!title) continue;

    const journal =
      extractFirstTag(articleXml, 'ISOAbbreviation') ||
      extractFirstTag(articleXml, 'Title') ||
      'Journal Not Specified';

    const pubDateMatch = articleXml.match(/<PubDate>[\s\S]*?<\/PubDate>/i);
    let year: number | null = null;
    if (pubDateMatch) {
      const yearText =
        extractFirstTag(pubDateMatch[0], 'Year') ||
        extractFirstTag(pubDateMatch[0], 'MedlineDate');
      const yMatch = yearText.match(/\b(19|20)\d{2}\b/);
      if (yMatch) year = parseInt(yMatch[0], 10);
    }

    const authorMatches =
      articleXml.match(/<Author(?:\s[^>]*)?>[\s\S]*?<\/Author>/g) || [];
    const authors: string[] = [];
    for (const aXml of authorMatches) {
      const last = extractFirstTag(aXml, 'LastName');
      const initials = extractFirstTag(aXml, 'Initials');
      const collective = extractFirstTag(aXml, 'CollectiveName');
      if (last) {
        authors.push(initials ? `${last} ${initials}` : last);
      } else if (collective) {
        authors.push(collective);
      }
    }

    const abstractMatches =
      articleXml.match(/<AbstractText(?:\s[^>]*)?>[\s\S]*?<\/AbstractText>/g) ||
      [];
    const abstractParts: string[] = [];
    for (const abXml of abstractMatches) {
      const labelMatch = abXml.match(/Label="([^"]+)"/i);
      const body = stripInnerXml(
        abXml
          .replace(/^<AbstractText[^>]*>/i, '')
          .replace(/<\/AbstractText>$/i, '')
      );
      if (body) {
        abstractParts.push(labelMatch ? `${labelMatch[1]}: ${body}` : body);
      }
    }

    let doi: string | null = null;
    const doiIdMatch = articleXml.match(
      /<ArticleId\s+IdType="doi">([\s\S]*?)<\/ArticleId>/i
    );
    if (doiIdMatch) {
      doi = normalizeDoi(stripInnerXml(doiIdMatch[1]));
    } else {
      const elocMatch = articleXml.match(
        /<ELocationID\s+EIdType="doi"[^>]*>([\s\S]*?)<\/ELocationID>/i
      );
      if (elocMatch) doi = normalizeDoi(stripInnerXml(elocMatch[1]));
    }

    let openAccessUrl: string | null = null;
    const pmcMatch = articleXml.match(
      /<ArticleId\s+IdType="pmc">([\s\S]*?)<\/ArticleId>/i
    );
    if (pmcMatch) {
      const pmcid = stripInnerXml(pmcMatch[1]);
      if (pmcid) {
        openAccessUrl = `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`;
      }
    }

    results.push({
      pmid: pmid || undefined,
      title,
      authors,
      year,
      journal,
      doi,
      abstract: abstractParts.join(' '),
      openAccessUrl,
      source: 'PubMed',
    });
  }

  return results;
}

export function parsePubMedESummaryJson(
  data: Record<string, unknown>,
  idList: string[]
): RawExternalPaper[] {
  const resultObj = (data.result || {}) as Record<
    string,
    {
      uid?: string;
      title?: string;
      pubdate?: string;
      fulljournalname?: string;
      source?: string;
      authors?: Array<{ name?: string }>;
      articleids?: Array<{ idtype?: string; value?: string }>;
    }
  >;

  const papers: RawExternalPaper[] = [];
  for (const id of idList) {
    const item = resultObj[id];
    if (!item || !item.title) continue;
    const yMatch = (item.pubdate || '').match(/\b(19|20)\d{2}\b/);
    const doiEntry = (item.articleids || []).find((a) => a.idtype === 'doi');
    const pmcEntry = (item.articleids || []).find((a) => a.idtype === 'pmc');

    papers.push({
      pmid: id,
      title: item.title.replace(/\.$/, '').trim(),
      authors: (item.authors || [])
        .map((a) => a.name?.trim())
        .filter((n): n is string => Boolean(n)),
      year: yMatch ? parseInt(yMatch[0], 10) : null,
      journal: item.source || item.fulljournalname || 'Journal Not Specified',
      doi: normalizeDoi(doiEntry?.value),
      abstract: '',
      openAccessUrl: pmcEntry?.value
        ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcEntry.value}/`
        : null,
      source: 'PubMed',
    });
  }
  return papers;
}

export function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined
): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const positioned: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      positioned.push([pos, word]);
    }
  }
  positioned.sort((a, b) => a[0] - b[0]);
  return positioned.map(([, word]) => word).join(' ');
}

export function simplifyPubMedQueryForOpenAlex(
  pubmedQuery: string,
  picoQuestion: string
): string {
  const cleaned = pubmedQuery
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/\b(AND|OR|NOT)\b/g, ' ')
    .replace(/\d{4}\/\d{2}\/\d{2}:\d{4}\/\d{2}\/\d{2}/g, ' ')
    .replace(/[()"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = cleaned.split(' ').filter((w) => w.length > 2);
  if (words.length >= 2 && words.length <= 14) {
    return words.join(' ');
  }
  if (words.length > 14) {
    return words.slice(0, 10).join(' ');
  }
  return picoQuestion.trim().slice(0, 160);
}

interface OpenAlexWork {
  id?: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  cited_by_count?: number;
  primary_location?: {
    source?: { display_name?: string | null } | null;
  } | null;
  best_oa_location?: {
    pdf_url?: string | null;
    landing_page_url?: string | null;
  } | null;
  open_access?: {
    is_oa?: boolean;
    oa_url?: string | null;
  } | null;
  authorships?: Array<{
    author?: { display_name?: string | null } | null;
  }>;
  abstract_inverted_index?: Record<string, number[]> | null;
}

function mapOpenAlexWork(work: OpenAlexWork): RawExternalPaper | null {
  const title = (work.title || work.display_name || '').trim();
  if (!title) return null;

  const authors = (work.authorships || [])
    .map((a) => a.author?.display_name?.trim())
    .filter((name): name is string => Boolean(name));

  const oaUrl =
    work.best_oa_location?.pdf_url ||
    work.best_oa_location?.landing_page_url ||
    work.open_access?.oa_url ||
    null;

  const shortId = work.id
    ? work.id.replace('https://openalex.org/', '')
    : undefined;

  return {
    openAlexId: shortId,
    title,
    authors,
    year: work.publication_year ?? null,
    journal:
      work.primary_location?.source?.display_name?.trim() ||
      'Journal Not Specified',
    doi: normalizeDoi(work.doi),
    abstract: reconstructOpenAlexAbstract(work.abstract_inverted_index),
    openAccessUrl: oaUrl,
    source: 'OpenAlex',
    citationCount: work.cited_by_count,
  };
}

async function runPubMedESearch(
  term: string,
  maxResults: number
): Promise<{
  idList: string[];
  totalCount: number;
  syntaxWarning?: string;
  error?: string;
}> {
  const { tool, email } = getNcbiParams();
  const searchUrl = new URL(
    'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi'
  );
  searchUrl.searchParams.set('db', 'pubmed');
  searchUrl.searchParams.set('term', term);
  searchUrl.searchParams.set('retmax', String(maxResults));
  searchUrl.searchParams.set('retmode', 'json');
  searchUrl.searchParams.set('sort', 'relevance');
  searchUrl.searchParams.set('tool', tool);
  searchUrl.searchParams.set('email', email);

  const searchRes = await fetch(searchUrl.toString(), {
    headers: { 'User-Agent': `${tool}/1.0 (${email})` },
    signal: AbortSignal.timeout(12000),
  });

  if (searchRes.status === 429) {
    // Respect NCBI 3 req/sec anonymous rate limit and retry once after brief pause
    await new Promise((r) => setTimeout(r, 650));
    const retryRes = await fetch(searchUrl.toString(), {
      headers: { 'User-Agent': `${tool}/1.0 (${email})` },
      signal: AbortSignal.timeout(12000),
    });
    if (!retryRes.ok) {
      return {
        idList: [],
        totalCount: 0,
        error: `PubMed ESearch rate limited (HTTP ${retryRes.status}). Please retry in a few seconds.`,
      };
    }
    const retryData = (await retryRes.json()) as {
      esearchresult?: {
        idlist?: string[];
        count?: string;
        ERROR?: string;
        errorlist?: { phrasesnotfound?: string[] };
      };
    };
    const rIdList = retryData.esearchresult?.idlist || [];
    const rTotal = parseInt(retryData.esearchresult?.count || '0', 10) || 0;
    return {
      idList: rIdList,
      totalCount: rTotal,
      error: retryData.esearchresult?.ERROR,
    };
  }

  if (!searchRes.ok) {
    return {
      idList: [],
      totalCount: 0,
      error: `PubMed ESearch returned HTTP ${searchRes.status}`,
    };
  }

  const searchData = (await searchRes.json()) as {
    esearchresult?: {
      idlist?: string[];
      count?: string;
      ERROR?: string;
      errorlist?: {
        phrasesnotfound?: string[];
        fieldsnotfound?: string[];
      };
    };
  };

  if (searchData.esearchresult?.ERROR) {
    return {
      idList: [],
      totalCount: 0,
      error: `PubMed syntax error: ${searchData.esearchresult.ERROR}`,
    };
  }

  const idList = searchData.esearchresult?.idlist || [];
  const totalCount = parseInt(searchData.esearchresult?.count || '0', 10) || 0;
  const badFields = searchData.esearchresult?.errorlist?.fieldsnotfound || [];
  const notFound = searchData.esearchresult?.errorlist?.phrasesnotfound || [];

  let syntaxWarning: string | undefined;
  if (badFields.length > 0) {
    syntaxWarning = `PubMed flagged unrecognized field tags (${badFields.join(', ')}); check bracket syntax.`;
  } else if (idList.length === 0 && notFound.length > 0) {
    syntaxWarning = `PubMed found 0 hits with strict phrases (${notFound.slice(0, 3).join(', ')}). Retrying with simplified keywords.`;
  }

  return { idList, totalCount, syntaxWarning };
}

export async function fetchPubMedPapers(
  pubmedQuery: string,
  fallbackKeywords: string,
  maxResults = 12
): Promise<{
  papers: RawExternalPaper[];
  totalCount: number;
  warnings: string[];
  error?: string;
}> {
  const { tool, email } = getNcbiParams();
  const warnings: string[] = [];

  try {
    let search = await runPubMedESearch(pubmedQuery, maxResults);
    if (search.syntaxWarning) warnings.push(search.syntaxWarning);

    // Resilience fallback: if bad MeSH syntax or 0 hits with strict query, retry once with clean keywords
    if (
      (search.error || search.idList.length === 0) &&
      fallbackKeywords.trim() &&
      fallbackKeywords.trim() !== pubmedQuery.trim()
    ) {
      const fallbackSearch = await runPubMedESearch(
        fallbackKeywords.trim(),
        maxResults
      );
      if (fallbackSearch.idList.length > 0) {
        warnings.push(
          'Strict MeSH/Boolean query returned 0 hits; loaded fallback keyword matches from PubMed.'
        );
        search = fallbackSearch;
      } else if (search.error) {
        return {
          papers: [],
          totalCount: 0,
          warnings,
          error: search.error,
        };
      }
    } else if (search.error) {
      return {
        papers: [],
        totalCount: 0,
        warnings,
        error: search.error,
      };
    }

    if (search.idList.length === 0) {
      return { papers: [], totalCount: 0, warnings };
    }

    // Primary record retrieval: EFetch XML (includes abstracts & PMC IDs)
    const fetchUrl = new URL(
      'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi'
    );
    fetchUrl.searchParams.set('db', 'pubmed');
    fetchUrl.searchParams.set('id', search.idList.join(','));
    fetchUrl.searchParams.set('retmode', 'xml');
    fetchUrl.searchParams.set('tool', tool);
    fetchUrl.searchParams.set('email', email);

    const fetchRes = await fetch(fetchUrl.toString(), {
      headers: { 'User-Agent': `${tool}/1.0 (${email})` },
      signal: AbortSignal.timeout(14000),
    });

    if (fetchRes.ok) {
      const xml = await fetchRes.text();
      const papers = parsePubMedXml(xml);
      if (papers.length > 0) {
        return { papers, totalCount: search.totalCount, warnings };
      }
    }

    // Fallback to ESummary JSON if EFetch fails or returns empty XML
    const summaryUrl = new URL(
      'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi'
    );
    summaryUrl.searchParams.set('db', 'pubmed');
    summaryUrl.searchParams.set('id', search.idList.join(','));
    summaryUrl.searchParams.set('retmode', 'json');
    summaryUrl.searchParams.set('tool', tool);
    summaryUrl.searchParams.set('email', email);

    const summaryRes = await fetch(summaryUrl.toString(), {
      headers: { 'User-Agent': `${tool}/1.0 (${email})` },
      signal: AbortSignal.timeout(10000),
    });
    if (!summaryRes.ok) {
      return {
        papers: [],
        totalCount: search.totalCount,
        warnings,
        error: `PubMed EFetch/ESummary unavailable (HTTP ${summaryRes.status}).`,
      };
    }

    const summaryJson = (await summaryRes.json()) as Record<string, unknown>;
    const summaryPapers = parsePubMedESummaryJson(summaryJson, search.idList);
    warnings.push(
      'PubMed EFetch XML was temporarily unavailable; retrieved metadata via ESummary fallback.'
    );
    return {
      papers: summaryPapers,
      totalCount: search.totalCount,
      warnings,
    };
  } catch (err) {
    return {
      papers: [],
      totalCount: 0,
      warnings,
      error:
        err instanceof Error
          ? `PubMed network error: ${err.message}`
          : 'PubMed request failed.',
    };
  }
}

export async function fetchOpenAlexPapers(
  searchTerms: string,
  yearFrom: number,
  yearTo: number,
  studyDesigns: StudyDesignFilter[],
  maxResults = 12
): Promise<{
  papers: RawExternalPaper[];
  totalCount: number;
  rateLimited?: boolean;
  error?: string;
}> {
  try {
    const url = new URL('https://api.openalex.org/works');
    const designHint =
      studyDesigns.includes('Systematic Review / Meta-Analysis') &&
      !studyDesigns.includes('RCT') &&
      !studyDesigns.includes('Cohort / Case-Control')
        ? `${searchTerms} systematic review`
        : searchTerms;

    url.searchParams.set('search', designHint);
    url.searchParams.set(
      'filter',
      `publication_year:${yearFrom}-${yearTo},type:article|review`
    );
    url.searchParams.set('per-page', String(maxResults));

    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'PerioMatrix/1.0 (Academic Literature Triage)' },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 429) {
      return {
        papers: [],
        totalCount: 0,
        rateLimited: true,
        error:
          'OpenAlex server rate limit reached; attempting browser-side OpenAlex lookup.',
      };
    }
    if (!res.ok) {
      return {
        papers: [],
        totalCount: 0,
        error: `OpenAlex API returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      meta?: { count?: number };
      results?: OpenAlexWork[];
    };
    const papers = (data.results || [])
      .map(mapOpenAlexWork)
      .filter((p): p is RawExternalPaper => p !== null);

    return {
      papers,
      totalCount: data.meta?.count ?? papers.length,
    };
  } catch (err) {
    return {
      papers: [],
      totalCount: 0,
      error: err instanceof Error ? err.message : 'OpenAlex request failed',
    };
  }
}

export async function enrichDoisWithOpenAlex(
  records: LiteratureRecord[],
  skipOpenAlex = false
): Promise<LiteratureRecord[]> {
  if (skipOpenAlex) return records;

  const missingOaDois = records
    .filter((r) => r.doi && !r.openAccessUrl)
    .map((r) => r.doi!)
    .slice(0, 20);

  if (missingOaDois.length === 0) return records;

  try {
    const filterValue = missingOaDois
      .map((d) => `https://doi.org/${d}`)
      .join('|');
    const url = new URL('https://api.openalex.org/works');
    url.searchParams.set('filter', `doi:${filterValue}`);
    url.searchParams.set('per-page', String(missingOaDois.length));

    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'PerioMatrix/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return records;

    const data = (await res.json()) as { results?: OpenAlexWork[] };
    const oaByDoi = new Map<
      string,
      { oaUrl: string | null; citations?: number }
    >();
    for (const work of data.results || []) {
      const doi = normalizeDoi(work.doi);
      if (!doi) continue;
      const oaUrl =
        work.best_oa_location?.pdf_url ||
        work.best_oa_location?.landing_page_url ||
        work.open_access?.oa_url ||
        null;
      oaByDoi.set(doi, { oaUrl, citations: work.cited_by_count });
    }

    return records.map((rec) => {
      if (!rec.doi) return rec;
      const enriched = oaByDoi.get(rec.doi);
      if (!enriched) return rec;
      return {
        ...rec,
        openAccessUrl: rec.openAccessUrl || enriched.oaUrl,
        citationCount: rec.citationCount ?? enriched.citations,
        source:
          rec.source === 'PubMed' && enriched.oaUrl
            ? ('PubMed + OpenAlex' as const)
            : rec.source,
      };
    });
  } catch {
    return records;
  }
}

export async function searchLiteratureCombined(params: {
  pubmedQuery: string;
  openAlexKeywords?: string;
  picoQuestion: string;
  studyDesigns: StudyDesignFilter[];
  yearFrom: number;
  yearTo: number;
  maxResultsPerSource?: number;
}): Promise<{
  records: LiteratureRecord[];
  pubmedTotal: number;
  openAlexTotal: number;
  openAlexRateLimited: boolean;
  openAlexQueryUsed: string;
  warnings: string[];
}> {
  const maxPerSource = params.maxResultsPerSource ?? 10;
  const openAlexSearch =
    params.openAlexKeywords?.trim() ||
    simplifyPubMedQueryForOpenAlex(params.pubmedQuery, params.picoQuestion);

  const [pmResult, oaResult] = await Promise.all([
    fetchPubMedPapers(params.pubmedQuery, openAlexSearch, maxPerSource),
    fetchOpenAlexPapers(
      openAlexSearch,
      params.yearFrom,
      params.yearTo,
      params.studyDesigns,
      maxPerSource
    ),
  ]);

  const warnings: string[] = [...pmResult.warnings];
  if (pmResult.error) warnings.push(pmResult.error);
  if (oaResult.error && !oaResult.rateLimited) warnings.push(oaResult.error);

  const merged = mergePubMedAndOpenAlex(pmResult.papers, oaResult.papers);
  const enriched = await enrichDoisWithOpenAlex(
    merged,
    Boolean(oaResult.rateLimited)
  );

  return {
    records: enriched,
    pubmedTotal: pmResult.totalCount,
    openAlexTotal: oaResult.totalCount,
    openAlexRateLimited: Boolean(oaResult.rateLimited),
    openAlexQueryUsed: openAlexSearch,
    warnings,
  };
}
