// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
import { CACHE_DURATION_MS, SAVED_FEEDBACK_MS } from './modules/constants.js';
import { isPrivateHost, initTabs, hydrateIcons } from './modules/utils.js';
import { cacheKey, evictOldCacheEntries } from './modules/cache.js';
import { startMcpPolling, stopMcpPolling, postToMcpServer, initMcpSetup } from './modules/mcp.js';
import {
  getActiveWebTab,
  getActiveTabAnyUrl,
  analyzePageContent,
  fetchPageSpeed,
  refreshSiteAccess,
  requestSiteAccess,
  hasSiteAccess,
} from './modules/analysis.js';
import {
  setRenderState,
  displayResults,
  setLoadingState,
  showError,
  updateToolLinks,
  updateLighthouseInDOM,
  showProgress,
  hideProgress,
  cleanupNofollowHighlights,
  clearNofollowState,
} from './modules/display.js';

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const analyzeBtn = document.getElementById('analyze-btn');
  const tabList = document.querySelector('.tabs[role="tablist"]');
  const tabContents = document.querySelectorAll('.tab-content');

  // Settings elements
  const settingsBtn = document.getElementById('settings-btn');
  const settingsPanel = document.getElementById('settings-panel');
  const closeSettingsBtn = document.getElementById('close-settings');
  const saveSettingsBtn = document.getElementById('save-settings');

  // State
  let currentUrl = '';
  let currentDomain = '';
  let analysisData = null;
  let sessionScanCounter = 0;
  let currentSettings = {}; // P14: module-level cache, avoids re-fetching on every displayAdvanced call

  // Initialize
  hydrateIcons(); // inline SVG icons for the static tool links in the Advanced tab
  init();

  async function init() {
    // E2: restore counter from session storage so it survives panel reopen within the same browser session
    try {
      const sd = await chrome.storage.session.get('sessionScanCounter');
      if (typeof sd.sessionScanCounter === 'number') sessionScanCounter = sd.sessionScanCounter;
    } catch { /* session storage unavailable — use in-memory counter */ }

    await refreshSiteAccess(); // so the Analyze click knows, without awaiting, whether to show the prompt
    await initializeTools();
    await loadStoredAnalysis();
    await loadSettings();
    initMcpSetup(); // settings panel: "Connect an AI agent (MCP)"
    startMcpPolling();
  }

  // Settings dialog: showModal() traps focus, makes the rest of the panel inert and closes on Escape
  settingsBtn.addEventListener('click', () => {
    if (!settingsPanel.open) settingsPanel.showModal();
  });

  closeSettingsBtn.addEventListener('click', () => {
    settingsPanel.close();
  });

  settingsPanel.addEventListener('close', () => {
    settingsBtn.focus(); // return focus to the button that opened the dialog
  });

  // Save settings
  saveSettingsBtn.addEventListener('click', async () => {
    const settings = {
      hreflang: document.getElementById('setting-hreflang').checked,
      nofollow: document.getElementById('setting-nofollow').checked,
      statuscode: document.getElementById('setting-statuscode').checked,
      pagespeedKey: document.getElementById('setting-pagespeed-key').value.trim()
    };

    await chrome.storage.local.set({ connascentSettings: settings });
    currentSettings = settings; // P14: keep module-level cache in sync

    // Show saved feedback
    saveSettingsBtn.textContent = 'Saved!';
    saveSettingsBtn.classList.add('saved');

    setTimeout(() => {
      saveSettingsBtn.textContent = 'Save Settings';
      saveSettingsBtn.classList.remove('saved');
      if (settingsPanel.open) settingsPanel.close();
    }, SAVED_FEEDBACK_MS);
  });

  async function loadSettings() {
    try {
      const stored = await chrome.storage.local.get('connascentSettings');
      if (stored.connascentSettings) {
        const settings = stored.connascentSettings;
        currentSettings = settings; // P14
        document.getElementById('setting-hreflang').checked = settings.hreflang || false;
        document.getElementById('setting-nofollow').checked = settings.nofollow || false;
        document.getElementById('setting-statuscode').checked = settings.statuscode || false;
        document.getElementById('setting-pagespeed-key').value = (settings.pagespeedKey || '').trim();
      }
    } catch (e) {
      console.error('Could not load settings:', e);
    }
  }

  // Tab switching: ARIA tabs pattern (aria-selected, roving tabindex, arrow keys) via initTabs (T8)
  initTabs(tabList, (tab) => {
    const panelId = tab.getAttribute('aria-controls');
    tabContents.forEach(tc => tc.classList.toggle('active', tc.id === panelId));
  });

  // Analyze button. Not async on purpose: chrome.permissions.request must run synchronously inside the
  // click (user gesture). It prompts only while site access is not granted yet.
  analyzeBtn.addEventListener('click', () => {
    const asking = !hasSiteAccess();
    const siteAccess = requestSiteAccess();
    runAnalysis(siteAccess, asking);
  });

  async function runAnalysis(siteAccess, asking) {
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = asking ? 'Waiting for site access...' : 'Analyzing...';

    try {
      // Waits for the user's answer if Chrome shows the site access prompt; resolves at once when granted.
      const granted = await siteAccess;
      analyzeBtn.textContent = 'Analyzing...';

      setLoadingState();
      showProgress(15, 'Analyzing page structure...');

      const tab = await getActiveWebTab();
      if (!tab) {
        // Without site access, Chrome hides the URL of tabs the extension may not read.
        const anyTab = await getActiveTabAnyUrl().catch(() => null);
        if (anyTab && !anyTab.url && !granted) {
          showError('Site access is needed to analyze this page. Press Analyze Page and choose Allow, '
            + 'or click the Connascent SEO toolbar icon while this page is open to allow this tab only.');
        } else {
          showError('Cannot analyze this page. Navigate to a regular webpage first.');
        }
        return;
      }

      currentUrl = tab.url;
      try { currentDomain = new URL(tab.url).hostname; } catch { currentDomain = ''; } // E4
      setRenderState({ currentUrl, currentDomain, currentSettings, analysisData });
      updateToolLinks();

      // Load API key from settings
      const stored = await chrome.storage.local.get('connascentSettings');
      const apiKey = stored.connascentSettings?.pagespeedKey || '';

      showProgress(30, 'Running DOM analysis...');

      const capturedUrl = currentUrl;
      // Start PageSpeed immediately — runs in background up to 120s
      // Local and private-network URLs are never sent to Google
      const pageSpeedPromise = isPrivateHost(capturedUrl)
        ? Promise.reject(new Error('Lighthouse skipped: local and private-network addresses are not sent to Google'))
        : fetchPageSpeed(capturedUrl, apiKey);
      // Handled below once the DOM results are in; this stops an unhandled rejection if the DOM step fails first
      pageSpeedPromise.catch(() => {});

      // Await only DOM analysis — typically completes in under a second
      const domResults = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: analyzePageContent });

      showProgress(90, 'Building results...');

      if (domResults?.[0]?.result) {
        const data = domResults[0].result;
        data.scanId = ++sessionScanCounter;
        chrome.storage.session.set({ sessionScanCounter }).catch(() => {}); // E2: persist across panel reopen
        // Keep a Frontend code scan of the same page when it is analysed again (modules/code-scan.js)
        const prevCodeScan = analysisData?.codeScan;
        if (prevCodeScan && cacheKey(prevCodeScan.summary?.pageUrl || '') === cacheKey(capturedUrl)) data.codeScan = prevCodeScan;
        analysisData = data;
        // Show SEO results immediately — Lighthouse section shows loading state
        setRenderState({ currentUrl, currentDomain, currentSettings, analysisData });
        displayResults(data, { lighthouseLoading: true });
        // Cache SEO data immediately; updated again when PageSpeed resolves
        const ck = cacheKey(capturedUrl); // P8: strip query string from cache key
        await chrome.storage.local.set({ [ck]: { data, timestamp: Date.now() } });
        evictOldCacheEntries(); // P7: trim oldest entries if near quota
        // B2: do NOT post to MCP yet — wait for PageSpeed to settle so the server receives one complete entry

        // PageSpeed updates its section when ready — independent of main flow
        pageSpeedPromise.then(psData => {
          data.pageSpeed = psData;
          setRenderState({ currentUrl, currentDomain, currentSettings, analysisData });
          updateLighthouseInDOM(data, capturedUrl);
          chrome.storage.local.set({ [ck]: { data, timestamp: Date.now() } }) // P6, P8
            .catch(err => console.error('Cache write failed (pageSpeed):', err.message));
          postToMcpServer(capturedUrl, data);
        }).catch(err => {
          console.error('PageSpeed API failed:', err);
          const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
          data.pageSpeedFailed = true;
          data.pageSpeedError = isTimeout
            ? 'Scan timed out — use the link above to run the full report'
            : err.message;
          setRenderState({ currentUrl, currentDomain, currentSettings, analysisData });
          updateLighthouseInDOM(data, capturedUrl);
          chrome.storage.local.set({ [ck]: { data, timestamp: Date.now() } }) // P6, P8
            .catch(err2 => console.error('Cache write failed (pageSpeedError):', err2.message));
          postToMcpServer(capturedUrl, data);
        });
      } else {
        showError('Failed to analyze page');
      }
    } catch (error) {
      showError(`Error: ${error.message}`);
    } finally {
      hideProgress();
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = 'Analyze Page';
    }
  }

  async function initializeTools() {
    try {
      const tab = await getActiveWebTab();
      if (!tab) {
        currentUrl = '';
        currentDomain = '';
        return;
      }
      currentUrl = tab.url;
      try { currentDomain = new URL(tab.url).hostname; } catch { currentDomain = ''; }
      setRenderState({ currentUrl, currentDomain, currentSettings, analysisData });
      updateToolLinks();
    } catch (e) {
      console.error('Could not get current tab:', e);
    }
  }

  async function loadStoredAnalysis() {
    try {
      const tab = await getActiveWebTab();
      if (!tab) return;
      // Q3: keep currentUrl in sync with the actual tab URL in case the tab navigated
      currentUrl = tab.url;
      try { currentDomain = new URL(tab.url).hostname; } catch { currentDomain = ''; }
      const ck = cacheKey(tab.url); // P8: normalise key (strip query string)
      const stored = await chrome.storage.local.get(ck);

      if (stored[ck]) {
        const { data, timestamp } = stored[ck];
        // Q2: guard against negative age (system clock rollback) — treat as expired if age < 0
        const cacheAge = Date.now() - timestamp;
        if (cacheAge >= 0 && cacheAge < CACHE_DURATION_MS) {
          analysisData = data;
          setRenderState({ currentUrl, currentDomain, currentSettings, analysisData });
          displayResults(data, { fromCache: true });
          return;
        }
      }
    } catch (e) {
      console.error('Could not load stored analysis:', e);
    }
  }

  // E8: clear highlights and stop polling when the side panel is closed
  window.addEventListener('beforeunload', () => {
    stopMcpPolling();
    cleanupNofollowHighlights();
  });

  // E8: clear tracked state when the highlighted tab navigates (page reload clears DOM highlights anyway)
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      clearNofollowState(tabId);
    }
  });
});
