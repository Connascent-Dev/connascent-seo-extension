# Third-party notices

Connascent SEO is released under the [MIT licence](LICENSE). It includes or is adapted from
the third-party material listed below, which keeps its own copyright and licence.

## claude-seo (SEO skills, agents and reference notes)

- Project: claude-seo by AgriciDaniel
- Source: <https://github.com/AgriciDaniel/claude-seo>
- Licence: MIT
- Used in: `seo-references/`. The skills in `seo-references/skills/` (except
  `skills/modern-web/`), the agents in `seo-references/agents/` and the reference notes
  (`cwv-thresholds.md`, `eeat-framework.md`, `google-seo-reference.md`, `quality-gates.md`,
  `schema-types.md`, `schema-templates.json`) are adapted from the February 2026 version of
  claude-seo, changed to work with the Connascent SEO extension and its MCP bridge.
  `skills/modern-web/` and `seo-references/README.md` are Connascent's own work.

Licence text, as published in the claude-seo repository:

```text
MIT License

Copyright (c) 2026 agricidaniel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Chillax font

- Typeface: Chillax, designed by Manushi Parikh
- Copyright: Indian Type Foundry
- Distributed by: Fontshare, <https://www.fontshare.com/fonts/chillax>
- Licence: ITF Free Font License (FFL), <https://www.fontshare.com/terms>. The full text
  ships as `License/FFL.txt` in the font download from Fontshare.
- Used in: `fonts/` and `standalone-extension/fonts/` (`Chillax-Variable.woff2`,
  `Chillax-Variable.woff`), loaded by the extension's side panel.

We chose Chillax because its rounded, relaxed letterforms keep dense SEO data readable in a
narrow side panel, and the variable font covers every weight we use in one small file. Thanks to
Manushi Parikh and Indian Type Foundry for making it freely available. Questions about the font
in this repository: <hello@connascent.com>.

**The font is not covered by the MIT licence.** The ITF Free Font License allows free
personal and commercial use, including embedding in applications, but does not allow
modifying the font files or redistributing them on their own. If you fork this project or
reuse its code, get your own copy of Chillax from Fontshare under its licence, or replace it
with another font.

## npm dependencies of the MCP bridge (mcp-server/)

These are installed by `npm install` and are not stored in this repository.

| Package | Licence | Copyright | Source |
| --- | --- | --- | --- |
| `@modelcontextprotocol/sdk` | MIT | Copyright (c) 2024 Anthropic, PBC | <https://github.com/modelcontextprotocol/typescript-sdk> |
| `zod` | MIT | Copyright (c) 2025 Colin McDonnell | <https://github.com/colinhacks/zod> |

Their own dependencies are listed with their licences in `mcp-server/package-lock.json`.
