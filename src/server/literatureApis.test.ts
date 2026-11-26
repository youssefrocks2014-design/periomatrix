import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePubMedESummaryJson,
  parsePubMedXml,
  reconstructOpenAlexAbstract,
  simplifyPubMedQueryForOpenAlex,
} from './literatureApis';

test('parsePubMedXml extracts PMID, title, authors, journal, year, DOI, PMC OA link, and abstract', () => {
  const sampleXml = `
    <PubmedArticleSet>
      <PubmedArticle>
        <MedlineCitation>
          <PMID>29123456</PMID>
          <Article>
            <Journal>
              <ISOAbbreviation>J Clin Periodontol</ISOAbbreviation>
              <JournalIssue>
                <PubDate><Year>2021</Year></PubDate>
              </JournalIssue>
            </Journal>
            <ArticleTitle>Platelet-rich fibrin in <i>periodontal</i> regeneration.</ArticleTitle>
            <Abstract>
              <AbstractText Label="BACKGROUND">Test background text.</AbstractText>
              <AbstractText Label="RESULTS">CAL gain was 3.1 mm (p &lt; 0.05).</AbstractText>
            </Abstract>
            <AuthorList>
              <Author><LastName>Miron</LastName><Initials>RJ</Initials></Author>
              <Author><LastName>Choukroun</LastName><Initials>J</Initials></Author>
            </AuthorList>
          </Article>
        </MedlineCitation>
        <PubmedData>
          <ArticleIdList>
            <ArticleId IdType="doi">10.1111/jcpe.13400</ArticleId>
            <ArticleId IdType="pmc">PMC8123456</ArticleId>
          </ArticleIdList>
        </PubmedData>
      </PubmedArticle>
    </PubmedArticleSet>
  `;

  const parsed = parsePubMedXml(sampleXml);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].pmid, '29123456');
  assert.equal(
    parsed[0].title,
    'Platelet-rich fibrin in periodontal regeneration.'
  );
  assert.deepEqual(parsed[0].authors, ['Miron RJ', 'Choukroun J']);
  assert.equal(parsed[0].year, 2021);
  assert.equal(parsed[0].journal, 'J Clin Periodontol');
  assert.equal(parsed[0].doi, '10.1111/jcpe.13400');
  assert.equal(
    parsed[0].openAccessUrl,
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC8123456/'
  );
  assert.equal(
    parsed[0].abstract,
    'BACKGROUND: Test background text. RESULTS: CAL gain was 3.1 mm (p < 0.05).'
  );
});

test('parsePubMedESummaryJson maps ESummary fallback payloads cleanly', () => {
  const papers = parsePubMedESummaryJson(
    {
      result: {
        uids: ['31234567'],
        '31234567': {
          uid: '31234567',
          title: 'Connective tissue graft vs PRF.',
          pubdate: '2020 Mar',
          source: 'J Periodontol',
          authors: [{ name: 'Tunali M' }],
          articleids: [
            { idtype: 'doi', value: '10.1002/jper.19-0011' },
            { idtype: 'pmc', value: 'PMC7000001' },
          ],
        },
      },
    },
    ['31234567']
  );

  assert.equal(papers.length, 1);
  assert.equal(papers[0].title, 'Connective tissue graft vs PRF');
  assert.equal(papers[0].year, 2020);
  assert.equal(papers[0].doi, '10.1002/jper.19-0011');
  assert.equal(
    papers[0].openAccessUrl,
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC7000001/'
  );
});

test('reconstructOpenAlexAbstract rebuilds abstract words in positional order', () => {
  const abstract = reconstructOpenAlexAbstract({
    Gingival: [0],
    recession: [1],
    coverage: [2],
    'improved.': [3],
  });
  assert.equal(abstract, 'Gingival recession coverage improved.');
});

test('simplifyPubMedQueryForOpenAlex strips PubMed field tags and boolean operators', () => {
  const clean = simplifyPubMedQueryForOpenAlex(
    '("Gingival Recession"[Mesh] OR gingival recession[tiab]) AND ("Platelet-Rich Fibrin"[Mesh] OR L-PRF[tiab]) AND ("Randomized Controlled Trial"[pt]) AND 2015/01/01:2026/12/31[dp]',
    'Fallback question'
  );
  assert.ok(!clean.includes('[Mesh]'));
  assert.ok(!clean.includes('[tiab]'));
  assert.ok(clean.toLowerCase().includes('gingival'));
  assert.ok(clean.toLowerCase().includes('fibrin'));
});
