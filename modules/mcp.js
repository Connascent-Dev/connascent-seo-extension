// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
import { MCP_URL } from './constants.js';
import { initTabs } from './utils.js';

// P9: poll the bridge for as long as the panel is open. The server may start after the panel
// opens (poll every 15 s while offline) or stop while it is open (keep checking every 30 s while
// connected, so the header dot turns grey again).
const POLL_OFFLINE_MS = 15000;
const POLL_CONNECTED_MS = 30000;

let mcpPollTimer = null;
let polling = false;
let lastStatus = { connected: false, agent: '', version: '', pagesInHistory: 0 };
let statusKnown = false; // false until the first check finishes
const statusListeners = new Set();

export function startMcpPolling() {
  if (polling) return;
  polling = true;
  const tick = async () => {
    await checkMcpStatus();
    if (!polling) return;
    mcpPollTimer = setTimeout(tick, lastStatus.connected ? POLL_CONNECTED_MS : POLL_OFFLINE_MS);
  };
  tick();
}

export function stopMcpPolling() {
  polling = false;
  if (mcpPollTimer) {
    clearTimeout(mcpPollTimer);
    mcpPollTimer = null;
  }
}

export function postToMcpServer(url, seoData) {
  fetch(`${MCP_URL}/seo-data`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, seoData, scanId: seoData.scanId ?? null }),
    signal: AbortSignal.timeout(2000),
  }).catch(() => {
    // MCP server not running — silent fail, extension works normally
  });
}

export async function checkMcpStatus() {
  try {
    const res = await fetch(`${MCP_URL}/status`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) {
      setAiStatus(false);
      return lastStatus;
    }
    const { agent, version, pagesInHistory } = await res.json();
    setAiStatus(true, agent || 'AI Agent', { version, pagesInHistory });
  } catch {
    setAiStatus(false);
  }
  return lastStatus;
}

// Last known bridge status, for the settings panel
export function getMcpStatus() {
  return { ...lastStatus };
}

// Subscribe to status changes; returns an unsubscribe function
export function onMcpStatusChange(listener) {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

export function setAiStatus(connected, agentName = '', extra = {}) {
  statusKnown = true;
  lastStatus = {
    connected,
    agent: connected ? agentName : '',
    version: connected ? String(extra.version ?? '') : '',
    pagesInHistory: connected ? Number(extra.pagesInHistory ?? 0) : 0,
  };
  statusListeners.forEach((fn) => {
    try { fn(getMcpStatus()); } catch { /* listener errors must not break polling */ }
  });

  const statusEl = document.getElementById('ai-status');
  const labelEl = document.getElementById('ai-status-label');
  if (!statusEl || !labelEl) return;
  if (connected) {
    statusEl.classList.add('connected');
    labelEl.textContent = agentName;
  } else {
    statusEl.classList.remove('connected');
    labelEl.textContent = 'AI offline';
  }
}

// ---------------------------------------------------------------------------
// Settings panel: "Connect an AI agent (MCP)"
// ---------------------------------------------------------------------------
const MCP_PACKAGE = 'connascent-seo-mcp';
const MCP_SERVER_NAME = 'connascent-seo';

function isWindows() {
  const p = navigator.userAgentData?.platform || navigator.platform || '';
  return /win/i.test(p);
}

function mcpServersJson(key = 'mcpServers', extra = {}) {
  return JSON.stringify({
    [key]: { [MCP_SERVER_NAME]: { ...extra, command: 'npx', args: ['-y', MCP_PACKAGE] } },
  }, null, 2);
}

function mcpClientSnippets() {
  // Claude Code on native Windows needs cmd /c to start npx
  const npx = isWindows() ? `cmd /c npx -y ${MCP_PACKAGE}` : `npx -y ${MCP_PACKAGE}`;
  return {
    'claude-code': {
      where: 'Run in a terminal. --scope user adds it for every project; leave it out to add it to the current project only.',
      code: `claude mcp add --scope user ${MCP_SERVER_NAME} -- ${npx}`,
      after: 'Or install the plugin (MCP server plus SEO skills): claude plugin marketplace add Connascent-Dev/connascent-seo-extension, then claude plugin install connascent-seo@connascent. Restart Claude Code and run /mcp to check.',
    },
    cursor: {
      where: 'Add to ~/.cursor/mcp.json (all projects) or .cursor/mcp.json in a project.',
      code: mcpServersJson(),
      after: 'Cursor picks it up under Settings > MCP. Turn it on there if it is off.',
    },
    windsurf: {
      where: 'Add to ~/.codeium/windsurf/mcp_config.json (Windsurf Settings > Cascade > MCP servers > View raw config).',
      code: mcpServersJson(),
      after: 'Press Refresh in the MCP servers list after saving.',
    },
    vscode: {
      where: 'Add to .vscode/mcp.json in your workspace, or run "MCP: Open User Configuration" for all workspaces.',
      code: mcpServersJson('servers', { type: 'stdio' }),
      after: 'VS Code uses a "servers" key, not "mcpServers". Start the server from the MCP view if it does not start by itself.',
    },
    other: {
      where: 'Any MCP client that starts local (stdio) servers, such as Claude Desktop (claude_desktop_config.json): add this to its MCP config.',
      code: mcpServersJson(),
      after: 'Restart the client after saving. The extension always looks for the server on port 27608.',
    },
  };
}

function renderMcpSetupStatus(status) {
  const box = document.getElementById('mcp-setup-status');
  const text = document.getElementById('mcp-setup-status-text');
  if (!box || !text) return;
  box.classList.toggle('connected', status.connected);
  if (status.connected) {
    const version = status.version ? ` (server ${status.version})` : '';
    const pages = status.pagesInHistory === 1 ? '1 page' : `${status.pagesInHistory} pages`;
    text.textContent = `Connected to ${status.agent || 'AI Agent'}${version}. ${pages} in its history.`;
  } else {
    text.textContent = 'MCP server not running. Add it with the command below, then restart your AI agent.';
  }
}

export function initMcpSetup() {
  const codeEl = document.getElementById('mcp-setup-code');
  const whereEl = document.getElementById('mcp-setup-where');
  const afterEl = document.getElementById('mcp-setup-after');
  const copyBtn = document.getElementById('mcp-setup-copy');
  const recheckBtn = document.getElementById('mcp-setup-recheck');
  const tablist = document.querySelector('.mcp-setup-tabs');
  const panel = document.getElementById('mcp-setup-panel');
  if (!codeEl || !copyBtn || !tablist) return;

  const snippets = mcpClientSnippets();

  // ARIA tabs pattern (aria-selected, roving tabindex, arrow keys) via the shared helper.
  // All tabs control one panel whose text is swapped, so its label follows the selected tab.
  initTabs(tablist, (tab) => {
    const s = snippets[tab.dataset.client] || snippets['claude-code'];
    codeEl.textContent = s.code;
    if (whereEl) whereEl.textContent = s.where;
    if (afterEl) afterEl.textContent = s.after;
    if (panel && tab.id) panel.setAttribute('aria-labelledby', tab.id);
  });

  let copyTimer = null;
  copyBtn.addEventListener('click', async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(codeEl.textContent);
    } catch {
      ok = false;
      // Fallback: select the text so the user can press Ctrl+C / Cmd+C
      const range = document.createRange();
      range.selectNodeContents(codeEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    copyBtn.textContent = ok ? 'Copied' : 'Copy manually';
    copyBtn.classList.toggle('copied', ok);
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copyBtn.textContent = 'Copy';
      copyBtn.classList.remove('copied');
    }, 1800);
  });

  if (recheckBtn) {
    recheckBtn.addEventListener('click', async () => {
      recheckBtn.disabled = true;
      await checkMcpStatus();
      recheckBtn.disabled = false;
    });
  }

  // Refresh when the settings panel opens, so the status is current
  document.getElementById('settings-btn')?.addEventListener('click', () => { checkMcpStatus(); });

  onMcpStatusChange(renderMcpSetupStatus);
  if (statusKnown) renderMcpSetupStatus(getMcpStatus());
}
