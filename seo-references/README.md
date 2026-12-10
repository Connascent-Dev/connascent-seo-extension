# SEO references for AI assistants

This folder holds instructions and reference notes for AI coding assistants, mainly
Claude Code. They are written to work with the Connascent SEO extension's MCP bridge: you
analyze a page in Chrome, and the assistant reads the result through the MCP tools
(`list_analyzed_pages`, `get_seo_data`, `get_seo_summary`, `get_page_issues`).

None of this is needed to use the extension itself. Most of it is adapted from the
MIT-licensed [claude-seo](https://github.com/AgriciDaniel/claude-seo) project by AgriciDaniel;
`skills/modern-web/` and this README are Connascent's own. The adapted files keep the
claude-seo copyright and MIT notice (see [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md));
Connascent's changes and additions are MIT as well (see [LICENSE](../LICENSE)).

## What is here

```text
seo-references/
|-- agents/        # Subagent definitions (one Markdown file each)
|-- skills/        # Skills (one folder each, with a SKILL.md)
|-- *.md, *.json   # Reference notes the agents and skills read
```

### agents/

Claude Code subagents. Each file has a front matter block with a name, a description and
the tools the agent may use, including the `connascent-seo` MCP tools.

| Agent | Focus |
| ----- | ----- |
| [seo-technical](agents/seo-technical.md) | Crawlability, indexability, security, URLs, mobile, Core Web Vitals, JavaScript rendering |
| [seo-content](agents/seo-content.md) | E-E-A-T, readability, content depth, thin content, AI citation readiness |
| [seo-schema](agents/seo-schema.md) | Detecting, validating and generating Schema.org JSON-LD |
| [seo-performance](agents/seo-performance.md) | Core Web Vitals and load performance from the PageSpeed data |

### skills/

Claude Code skills. The assistant loads one when your request matches its description, or
you call it by name.

| Skill | Use it for |
| ----- | ---------- |
| [seo-audit](skills/seo-audit/SKILL.md) | Full audit of the analyzed pages, with a health score and an action plan |
| [seo-page](skills/seo-page/SKILL.md) | Deep review of a single page |
| [seo-technical](skills/seo-technical/SKILL.md) | Technical SEO audit, including robots.txt and AI crawler rules |
| [seo-content](skills/seo-content/SKILL.md) | Content quality and E-E-A-T |
| [seo-schema](skills/seo-schema/SKILL.md) | Structured data checks and JSON-LD generation |
| [seo-images](skills/seo-images/SKILL.md) | Alt text, formats, sizes, lazy loading |
| [seo-hreflang](skills/seo-hreflang/SKILL.md) | International SEO and hreflang |
| [seo-geo](skills/seo-geo/SKILL.md) | Visibility in AI search (AI Overviews, ChatGPT search, Perplexity) |
| [seo-competitor-pages](skills/seo-competitor-pages/SKILL.md) | "X vs Y" and "alternatives to X" pages |
| [seo-programmatic](skills/seo-programmatic/SKILL.md) | Pages generated at scale from data |
| [seo-plan](skills/seo-plan/SKILL.md) | SEO strategy, with templates per business type in `assets/` |
| [modern-web](skills/modern-web/SKILL.md) | Fix plan for the extension's Modern Web findings |

### Reference files

| File | Content |
| ---- | ------- |
| [google-seo-reference.md](google-seo-reference.md) | Summary of Google Search essentials, E-E-A-T, Core Web Vitals and spam policies, with links to Google's documentation |
| [cwv-thresholds.md](cwv-thresholds.md) | Core Web Vitals metrics and thresholds |
| [eeat-framework.md](eeat-framework.md) | E-E-A-T evaluation criteria |
| [quality-gates.md](quality-gates.md) | Minimum content standards by page type |
| [schema-types.md](schema-types.md) | Schema.org types: active, restricted and deprecated for rich results |
| [schema-templates.json](schema-templates.json) | Ready-to-use JSON-LD templates |

Most notes carry an "Updated" date. Search guidance changes often, so check anything
important against Google's own documentation.

## Using them with Claude Code

First set up the MCP bridge so the assistant can read your analyses. See the
[AI integration section of the main README](../README.md#ai-integration-mcp-bridge).

### Option 1: work inside this repository

Open Claude Code in the repository root. The skills and agents refer to the reference
files by their path in this repository (for example `seo-references/schema-types.md`), so
this is the setup where every reference resolves.

### Option 2: the Claude Code plugin

The repository is also a Claude Code plugin marketplace. Installing the `connascent-seo`
plugin starts the MCP bridge and adds the skills in `skills/`. Plugin skills are namespaced,
for example `connascent-seo:seo-audit`. The install commands are in the main README.
The plugin does not install the agents; copy them as in option 3 if you want them.

### Option 3: copy into your user folder

To use them in any project, copy them into your Claude Code user folder:

```bash
# skills: one folder per skill
mkdir -p ~/.claude/skills
cp -r seo-references/skills/* ~/.claude/skills/

# agents: one file per agent
mkdir -p ~/.claude/agents
cp seo-references/agents/*.md ~/.claude/agents/
```

On Windows the user folder is `%USERPROFILE%\.claude\`.

Outside this repository the `seo-references/...` paths in the skills do not exist. The
skills still work, but the assistant cannot open those reference files unless you also
copy them into the project you are working in, under `seo-references/`.

Restart Claude Code after copying. Then try, for example:

```text
Run an SEO audit of the pages I analyzed.
Check the schema on this page and suggest JSON-LD fixes.
What should I fix first on this page for Core Web Vitals?
```
