---
name: seo-audit
description: >
  Full website SEO audit with parallel subagent delegation. Uses the pages
  analysed in the Connascent SEO extension (up to 5 per session), detects
  business type, delegates to the specialist agents, generates health score. Use when user says "audit", "full SEO check", "analyze my site",
  or "website health check".
---

# Full Website SEO Audit

## MCP Data Source (Connascent SEO Extension)

The extension provides all on-page SEO data for analyzed pages. Use MCP tools as your
primary data source instead of fetching pages manually:

1. `list_analyzed_pages` — see all scanned pages (up to 5)
2. `get_page_issues` — detected problems grouped by severity
3. `get_seo_summary` — key metrics (title, description, headings, links, images, schema)
4. `get_seo_data` — full raw data including PageSpeed scores, CWV, schema blocks, hreflang

## Process

1. **Call `list_analyzed_pages`** — identify which pages are available for audit
2. **Call `get_page_issues`** — get the quick problem overview per page
3. **Call `get_seo_summary`** — get key metrics for each page
4. **Call `get_seo_data`** — get full data when deep analysis is needed
5. **Detect business type** — analyze homepage signals from the data
6. **Delegate to sub-skills** (if available, otherwise run inline sequentially):
   - `seo-technical` — robots, canonicals, hreflang, Core Web Vitals, security
   - `seo-content` — E-E-A-T, readability, thin content, AI citation readiness
   - `seo-schema` — detection, validation, generation recommendations
   - `seo-performance` — LCP, INP, CLS from PageSpeed data
7. **Score** — aggregate into SEO Health Score (0-100)
8. **Report** — generate prioritized action plan

## Output Files

- `FULL-AUDIT-REPORT.md` — Comprehensive findings
- `ACTION-PLAN.md` — Prioritized recommendations (Critical → High → Medium → Low)

## Scoring Weights

| Category | Weight |
|----------|--------|
| Technical SEO | 25% |
| Content Quality | 25% |
| On-Page SEO | 20% |
| Schema / Structured Data | 10% |
| Performance (CWV) | 10% |
| Images | 5% |
| International SEO | 5% |

## Report Structure

### Executive Summary
- Overall SEO Health Score (0-100)
- Business type detected
- Top 5 critical issues
- Top 5 quick wins

### Technical SEO
- Crawlability issues
- Indexability problems
- Security concerns
- Core Web Vitals status

### Content Quality
- E-E-A-T assessment
- Thin content pages
- Duplicate content issues
- Readability scores

### On-Page SEO
- Title tag issues
- Meta description problems
- Heading structure
- Internal linking gaps

### Schema & Structured Data
- Current implementation
- Validation errors
- Missing opportunities

### Performance
- LCP, INP, CLS scores
- Resource optimization needs
- Third-party script impact

### Images
- Missing alt text
- Oversized images
- Format recommendations

### AI Search Readiness
- Citability score
- Structural improvements
- Authority signals

## Priority Definitions

- **Critical**: Blocks indexing or causes penalties (fix immediately)
- **High**: Significantly impacts rankings (fix within 1 week)
- **Medium**: Optimization opportunity (fix within 1 month)
- **Low**: Nice to have (backlog)
