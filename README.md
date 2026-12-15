# Prozorro Tender Parser

A NestJS service that crawls the public API of **Prozorro**, Ukraine's public procurement system, finds tenders that match a list of keywords and exports them to Excel, one file per keyword.

Built to find procurement opportunities in sports institutions (Olympic training centres, sports schools, national teams), but the keyword list is just a config file.

## Features

- **Streams the whole tender feed** with an async generator: page by page, 100 tenders per page
- **Parallel detail fetching**: 20 concurrent requests per batch with a keep-alive HTTPS agent
- **Retries** failed requests and skips tenders that still fail, so one bad record doesn't stop the run
- **Resumable**: the feed offset is saved to `resume-offset.json`, so a restart continues where it stopped
- **Duplicate filtering** by tender ID
- **Keyword matching** across the title, description, items and lots
- **Safe Excel export**: results are written after every page through a temp file plus an atomic rename, the previous file is backed up, and long text is trimmed to Excel's cell limit

## Tech stack

NestJS 11 · TypeScript · axios · SheetJS (xlsx) · ExcelJS

## How it works

```
GET /prozorro/parse?pages=N
  └─ ProzorroApiService.getTendersByPages()   ← public.api.openprocurement.org/api/2.5/tenders
        └─ for each page: fetch full tenders (20 in parallel, 2 retries)
              └─ TenderProcessorService.processTender()  → match KEYWORDS
                    └─ saveResults() → results/<keyword>.xlsx  (+ backups/)
```

## Getting started

```bash
npm install
npm run start:dev
# parse 10 pages (~1000 tenders):
curl "http://localhost:8000/prozorro/parse?pages=10"
```

Leave out `pages` to crawl the whole feed. Results go to `results/`.

### Configuration

- Keywords: `src/prozorro/keywords.config.ts`
- `PORT`: HTTP port (default `8000`)

No API key is needed: the Prozorro API is public.
