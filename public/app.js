import {
  chainAccountsFromPhrase,
  chainAccountsFromPrivateKey,
  createPhraseAccount,
  evmTransferReserve,
  readNativeBalance,
  waitEvmReceipt,
} from "./chains-bundle.js";
import {
  SAFE_MARKETS,
  assertBtcAddress,
  assertSolAddress,
  base64UrlToBytes,
  bytesToBase64Url,
  decryptWalletFile,
  fetchBtcFeeRate,
  fetchBtcUtxos,
  AAVE_CORE_HUB,
  AAVE_MAIN_SPOKE,
  formatHealth,
  healthAfterBorrow,
  healthAfterRepay,
  healthAfterWithdraw,
  healthToNumber,
  loadAaveMarket,
  maxSafeBorrow,
  maxSafeWithdraw,
  maxSendableBtc,
  maxSendableSol,
  maxWrappableEth,
  openWithPrf,
  parseAaveAmount,
  planBorrow,
  planRepay,
  planSupply,
  planWithdraw,
  rateToPercent,
  safeBorrowHeadroomValue,
  usdOf,
  fetchIndexerHistory,
  historyFilters,
  historyItemsFromNode,
  matchesHistoryFilter,
  readChainActivity,
  rewardWindowCounts,
  ETH_WETH,
  HEMI_NATIVE,
  JUP_BRIDGE,
  SAFE_ROUTES,
  SUSHI_ROUTER,
  WSOL_MINT,
  counterpartToken,
  decodeAmountsOut,
  encodeGetAmountsOut,
  jupTunnelPair,
  lockedSwapRoute,
  quoteHemiSushi,
  quoteJupiter,
  quoteJupBridge,
  safeBalances,
  safeCancelOrder,
  safeDepositAddress,
  safeDepth,
  safeLimitOrder,
  safeOpenOrders,
  safePair,
  safePublicNetwork,
  safeSlippagePrice,
  safeSwap,
  safeTicker,
  safeWithdrawCoin,
  sushiPath,
  tunnelEnds,
  walkBook,
  sealWithPrf,
} from "./extra-bundle.js";
import { answerDappRequest, CHAINS, DappError } from "./dapp-bundle.js";
import { FitAddon, Terminal } from "./xterm-bundle.js";
import { smbLinks } from "./files-core.js";
import { createFilesView } from "./files-view.js";
import { createHogsView } from "./hogs-view.js";
import { refreshPhoneApp, wirePhoneCard } from "./phone-settings.js";
import { refreshJellyfinLan, wireJellyfinLan } from "./jellyfin-lan.js";
import { validateAddress } from "./wallet-bundle.js";
import {
  ROOT_ID as BOOKMARK_ROOT,
  addBookmark as addBookmarkEntry,
  addFolder as addBookmarkFolder,
  exportNetscape as exportBookmarkHtml,
  favorites as bookmarkFavorites,
  findByUrl as findBookmarkByUrl,
  folderPath as bookmarkFolderPath,
  folderTree as bookmarkFolderTree,
  hostLabel as bookmarkHost,
  importNetscape as importBookmarkHtml,
  listBookmarks as listBookmarkEntries,
  loadStore as loadBookmarkStore,
  moveFavorite as moveFavoriteTo,
  nudgeBookmark as nudgeBookmarkEntry,
  removeBookmark as removeBookmarkEntry,
  removeFolder as removeBookmarkFolder,
  renameFolder as renameBookmarkFolder,
  safeUrl as bookmarkSafeUrl,
  saveStore as saveBookmarkStore,
  toggleFavorite as toggleBookmarkFavorite,
  updateBookmark as updateBookmarkEntry,
} from "./bookmarks-store.js";

const STORE = "hog-wallet-v1";
const PASSKEY_KEY = "hog-passkey";
const LAST_URL = "hog-last-url";
const HISTORY_KEY = "hog-history";
const WALLET_OPEN_KEY = "hog-wallet-open";
const TABS_OPEN_KEY = "hog-tabs-open";
const NAME_KEY = "hog-account-name";
const LOCK_KEY = "hog-autolock";
const ACCOUNT_INDEX_KEY = "hog-account-index";
const ACCOUNT_BOOK_KEY = "hog-account-book";
const KDF_V1 = 150_000;
const KDF_V2 = 600_000;
const DISPLAY_KEY = "hog-display";
const SITES_KEY = "hog-dapp-sites";
const CHAIN_KEY = "hog-wallet-chain";
const CHAIN_VIEW = {
  defi: { symbol: "WART", label: "Warthog DeFi", chainKey: "" },
  mainnet: { symbol: "WART", label: "Warthog mainnet", chainKey: "" },
  ethereum: { symbol: "ETH", label: "Ethereum", chainKey: "0x1" },
  bitcoin: { symbol: "BTC", label: "Bitcoin", chainKey: "" },
  hemi: { symbol: "ETH", label: "Hemi", chainKey: "0xa867" },
  solana: { symbol: "SOL", label: "Solana", chainKey: "" },
};
const EVM_RPC = {
  ethereum: { chainId: 1n, url: "https://ethereum.publicnode.com" },
  hemi: { chainId: 43111n, url: "https://rpc.hemi.network/rpc" },
};
const SOL_RPC = "https://solana.publicnode.com";
const HOLDINGS = {
  ethereum: [
    { symbol: "ETH", name: "Ether", mark: "eth", decimals: 18, native: true },
    { symbol: "USDC", name: "USD Coin", mark: "usdc", decimals: 6, address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" },
    { symbol: "USDT", name: "Tether", mark: "usdt", decimals: 6, address: "0xdAC17F958D2ee523a2206206994597C13D831ec7" },
    { symbol: "WBTC", name: "Wrapped Bitcoin", mark: "wbtc", decimals: 8, address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599" },
  ],
  hemi: [
    { symbol: "ETH", name: "Hemi ETH", mark: "eth", decimals: 18, native: true },
    { symbol: "hemiBTC", name: "hemiBTC", mark: "btc", decimals: 8, address: "0xAA40c0c7644e0b2B224509571e10ad20d9C4ef28" },
    { symbol: "HEMI", name: "HEMI", mark: "hemi", decimals: 18, address: "0x99e3dE3817F6081B2568208337ef83295b7f591D" },
    { symbol: "VUSD", name: "VUSD", mark: "vusd", decimals: 18, address: "0x7A06C4AeF988e7925575C50261297a946aD204A8" },
    { symbol: "USDT", name: "Tether", mark: "usdt", decimals: 6, address: "0xbB0D083fb1be0A9f6157ec484b6C79E0A4e31C2e" },
  ],
  solana: [
    { symbol: "SOL", name: "Solana", mark: "sol", decimals: 9, native: true },
    { symbol: "USDC", name: "USD Coin", mark: "usdc", decimals: 6, mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
    { symbol: "USDT", name: "Tether", mark: "usdt", decimals: 6, mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" },
    { symbol: "JUP", name: "Jupiter", mark: "jup", decimals: 6, mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  ],
  bitcoin: [
    { symbol: "BTC", name: "Bitcoin", mark: "btc", decimals: 8, native: true },
  ],
};
const HISTORY_CAP = 40;
const E8 = 100_000_000n;
const NETWORKS = {
  defi: {
    label: "DeFi testnet",
    base: "https://warthog-defitestnet.duckdns.org",
  },
  mainnet: {
    label: "Mainnet",
    base: "https://warthognode.duckdns.org",
  },
};
const NODE_ORIGIN = "https://browser-node.netlify.app";
const DDG_HOME = "https://duckduckgo.com/";
const WALLET_PAGES = [
  "home", "send", "receive", "trade", "swap", "liquidity", "mint",
  "safetrade", "aave", "activity", "activity-detail", "settings", "account", "accounts", "key",
  "phrase", "autolock", "display", "nodes", "ledger", "sites",
];
const TRADE_PAGES = new Set(["trade", "swap", "liquidity", "mint", "safetrade", "aave"]);
const SETTINGS_PAGES = new Set(["settings", "account", "accounts", "key", "phrase", "autolock", "display", "nodes", "ledger", "sites"]);

const $ = (id) => document.getElementById(id);

const addressInput = $("address");
const frame = $("frame");
const nodeFrame = $("node-frame");
const home = $("home");
const status = $("status");
const statusText = $("status-text");
const wallet = $("wallet");
const networkSelect = $("network");

const tabs = [];
const loads = new Map();
const navGen = new Map();
let activeId = 0;
let tabSeq = 1;
let viewSeq = 0;
let session = null;
let lockTimer = 0;
let lockDeadline = 0;
let safeCreds = null;
let safeRows = [];
let safeChecked = false;
let safeChecking = false;
let safeCheckGen = 0;
const safeUi = {
  panel: "swap",
  network: "Warthog",
  payId: "wart:wart-key",
  receiveId: "usdt:erc20_key",
  slippage: 100,
  last: 0,
  depth: null,
  confirm: false,
  walletFree: null,
};
let safePaintGen = 0;
let swapDexMode = "market";
const chainForm = {
  mode: "swap",
  venue: "stargate",
  target: "",
  direction: "deposit",
  slippage: 100,
  payId: "",
  receiveId: "",
};
let chainQuoteTimer = 0;
let chainQuoteGen = 0;
let chainAvailable = null;
let aaveMarket = null;
let aaveAction = "supply";
let aaveAssetKey = "eth";
let aaveFull = false;
let aavePending = null;
let aavePlanning = false;
let aaveLoadNote = "";
const AAVE_MARKS = {
  ETH: "#627eea",
  WETH: "#627eea",
  wstETH: "#00a3ff",
  weETH: "#8c7bff",
  WBTC: "#f7931a",
  cbBTC: "#f7931a",
  USDC: "#2775ca",
  USDT: "#26a17b",
  GHO: "#b6509e",
};
let vaultWorker = null;
let vaultSeq = 0;
const vaultPending = new Map();

function packValue(value) {
  if (typeof value === "bigint") return { $bigint: value.toString() };
  if (value instanceof Uint8Array) {
    return { $bytes: `0x${[...value].map((byte) => byte.toString(16).padStart(2, "0")).join("")}` };
  }
  if (Array.isArray(value)) return value.map(packValue);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = packValue(item);
    return out;
  }
  return value;
}

function vaultCall(action, payload) {
  if (!vaultWorker) {
    const worker = new Worker(new URL("./vault-worker.js", import.meta.url), { type: "module" });
    vaultWorker = worker;
    worker.onmessage = (event) => {
      const data = event.data || {};
      const waiter = vaultPending.get(data.id);
      if (!waiter) return;
      vaultPending.delete(data.id);
      if (data.ok) waiter.resolve(data.result);
      else waiter.reject(new Error(data.error || "The signing worker rejected the request."));
    };
    worker.onerror = () => {
      if (vaultWorker !== worker) return;
      vaultWorker = null;
      for (const waiter of vaultPending.values()) waiter.reject(new Error("The signing worker stopped."));
      vaultPending.clear();
    };
  }
  const id = ++vaultSeq;
  return new Promise((resolve, reject) => {
    vaultPending.set(id, { resolve, reject });
    try {
      vaultWorker.postMessage({ id, action, payload: packValue(payload || {}) });
    } catch (error) {
      vaultPending.delete(id);
      reject(error);
    }
  });
}

function publicAccount(account) {
  return {
    address: account.address,
    evmAddress: account.evmAddress || "",
    btcAddress: account.btcAddress || "",
    solAddress: account.solAddress || "",
    accountIndex: Number.isInteger(account.accountIndex) ? account.accountIndex : 0,
    hasPhrase: Boolean(account.hasPhrase || account.phrase),
  };
}

function lockMinutes() {
  const raw = localStorage.getItem(LOCK_KEY);
  if (raw == null || raw === "") return 15;
  const minutes = Number(raw);
  return [0, 1, 5, 15, 30, 60].includes(minutes) ? minutes : 15;
}

function dropSession() {
  clearTimeout(lockTimer);
  lockDeadline = 0;
  safeCreds = null;
  safeRows = [];
  safeChecked = false;
  safeChecking = false;
  safeCheckGen += 1;
  const safeKey = $("safe-key");
  const safeSecret = $("safe-secret");
  if (safeKey) safeKey.value = "";
  if (safeSecret) safeSecret.value = "";
  const safeCheckError = $("safe-check-error");
  if (safeCheckError) safeCheckError.textContent = "";
  safeUi.walletFree = null;
  if ($("safe-balances")) paintSafeBalances();
  if ($("safe-key-status")) paintSafeKeyStatus();
  if ($("safe-check")) paintSafeCheckButton();
  if ($("safe-free")) paintSafeQuote();
  vaultCall("lock", {}).catch(() => {});
  session = null;
  balance = null;
  clearActivityState();
  paintLockLeft();
}

function signHeld(kind, args) {
  return vaultCall("signWart", { kind, args });
}

const hogSigner = {
  signMessage(message) {
    if (message instanceof Uint8Array) return vaultCall("signMessage", { encoding: "hex", message });
    return vaultCall("signMessage", { encoding: "string", message: String(message ?? "") });
  },
  signTypedData(domain, types, message) {
    return vaultCall("signTypedData", { domain, types, message });
  },
  signTransaction(tx) {
    return vaultCall("signTransaction", { tx });
  },
};
let balance = null;
let refreshGen = 0;
let wartUsd = 0;
let wartUsdAt = 0;
let activityIdentity = "";
let activityFetch = 0;
let activityTab = "history";
let chainTab = "transfers";
let historyAll = [];
let historyMode = null;
let historyFilter = "all";
let historyVisible = 7;
let historyError = "";
let historyLoading = false;
let historyOpen = true;
let historyHasMore = false;
let historyNextPage = 2;
let historyFromId = null;
let historyLoadingMore = false;
let historyFilterOpen = false;
let activityDetail = null;
let chainRows = [];
let chainError = "";
let chainLoading = false;
let pendingItems = [];
let orderGroups = [];
let ordersError = "";
let ordersLoading = false;
let reviewing = false;
let pendingAccount = null;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToB64(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function b64ToBytes(value) {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

function kdfIterations(record) {
  if (!record || record.v !== 2) return KDF_V1;
  const n = Number(record.iterations);
  if (!Number.isInteger(n) || n < KDF_V2) return KDF_V2;
  if (n > 2_000_000) return 2_000_000;
  return n;
}

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function sealKey(privateKey, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, KDF_V2);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(privateKey)),
  );
  return { v: 2, iterations: KDF_V2, salt: bytesToB64(salt), iv: bytesToB64(iv), ct: bytesToB64(ct) };
}

async function openKey(record, password) {
  const key = await deriveKey(password, b64ToBytes(record.salt), kdfIterations(record));
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(record.iv) },
    key,
    b64ToBytes(record.ct),
  );
  return decoder.decode(plain);
}

function savedRecord() {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function parseWartToE8(input) {
  const text = String(input ?? "").trim();
  if (!/^\d+(\.\d{0,8})?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  const padded = (frac + "00000000").slice(0, 8);
  return BigInt(whole) * E8 + BigInt(padded);
}

function formatE8(value) {
  const raw = BigInt(value);
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const whole = abs / E8;
  let frac = (abs % E8).toString().padStart(8, "0");
  const places = localStorage.getItem(DISPLAY_KEY) || "full";
  if (places !== "full") frac = frac.slice(0, Number(places));
  frac = frac.replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${frac ? `.${frac}` : ""}`;
}

function e8Of(value) {
  if (value == null) return 0n;
  if (typeof value === "object") {
    const raw = value.E8 ?? value.u64 ?? value.amount;
    if (raw == null) return 0n;
    try {
      return BigInt(raw);
    } catch {
      return 0n;
    }
  }
  return 0n;
}

function breakdownOf(data) {
  if (typeof data?.balance === "string" || typeof data?.balance === "number") {
    const total = parseWartToE8(String(data.balance)) ?? 0n;
    return { total, locked: 0n, mempool: 0n, available: total };
  }
  const container =
    data?.wart ||
    (data?.balance && typeof data.balance === "object" ? data.balance : data) ||
    {};
  const total = e8Of(container.total ?? container);
  const locked = e8Of(container.locked);
  const mempool = e8Of(container.mempool);
  const spent = locked + mempool;
  const available = total > spent ? total - spent : 0n;
  return { total, locked, mempool, available };
}

function selectedChain() {
  return CHAIN_VIEW[networkSelect.value] ? networkSelect.value : "mainnet";
}

function isWartChain(chain = selectedChain()) {
  return chain === "defi" || chain === "mainnet";
}

function savedWartNet() {
  return localStorage.getItem("hog-wart-net") === "defi" ? "defi" : "mainnet";
}

function networkId() {
  const chain = selectedChain();
  if (isWartChain(chain)) return chain;
  return savedWartNet();
}

function activeAddress() {
  if (!session) return "";
  const chain = selectedChain();
  if (chain === "ethereum" || chain === "hemi") return session.evmAddress || "";
  if (chain === "bitcoin") return session.btcAddress || "";
  if (chain === "solana") return session.solAddress || "";
  return session.address || "";
}

function network() {
  return NETWORKS[networkId()];
}

async function nodeGet(path) {
  const url = `/api/node?base=${encodeURIComponent(network().base)}&path=${encodeURIComponent(path)}`;
  const response = await fetch(url);
  const json = await response.json();
  if (!response.ok || json.code !== 0) {
    throw new Error(json.error || "The Warthog node did not answer");
  }
  return json.data;
}

async function nodePost(path, body) {
  const response = await fetch("/api/node", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ base: network().base, path, body }),
  });
  const json = await response.json();
  if (!response.ok || json.code !== 0) {
    throw new Error(json.error || "The node rejected the transaction");
  }
  return json.data;
}

function setSetupError(message) {
  $("setup-error").textContent = message || "";
}

function setSendError(message) {
  $("send-error").textContent = message || "";
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function activeTab() {
  return tabs.find((tab) => tab.id === activeId) || null;
}

function bump(tabId) {
  const next = (navGen.get(tabId) || 0) + 1;
  navGen.set(tabId, next);
  return next;
}

function abortLoad(tabId) {
  const controller = loads.get(tabId);
  if (!controller) return;
  loads.delete(tabId);
  controller.abort();
}

function isNodeUrl(value) {
  try {
    return new URL(value).origin === NODE_ORIGIN;
  } catch {
    return false;
  }
}

function desktopOn() {
  return Boolean(window.__hogDesktop);
}

function isNativeTab(tab) {
  return desktopOn() && Boolean(tab) && tab.kind !== "node" && tab.kind !== "shell";
}

function resolveAddress(text) {
  const raw = String(text || "").trim();
  if (!raw) return { error: "Enter a URL or a search" };
  if (/^hog-post:/i.test(raw)) return { error: "This browser opens links. It does not submit forms." };
  const target = looksLikeUrl(raw) ? raw : `https://duckduckgo.com/?q=${encodeURIComponent(raw)}`;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(target) ? target : `https://${target}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return { error: "That address is not a URL" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { error: "Only http and https pages can be opened" };
  }
  if (url.username || url.password) return { error: "URLs with a username or password are blocked" };
  const host = url.hostname.toLowerCase();
  if (host === "169.254.169.254" || host === "metadata.google.internal") {
    return { error: "That host is blocked" };
  }
  return { href: url.href };
}

function parkNode() {
  nodeFrame.classList.remove("is-front");
  nodeFrame.inert = true;
}

function reportShareDrop() {
  const zone = $("share-drop");
  const settings = $("browser-settings");
  if (!zone || !settings || settings.hidden) {
    desktopCommand("drop-box:0,0,0,0");
    return;
  }
  const rect = zone.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 36 || rect.bottom < 40) {
    desktopCommand("drop-box:0,0,0,0");
    return;
  }
  desktopCommand(`drop-box:${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)},${Math.round(rect.height)}`);
}

function hideBrowserSettings() {
  hideBookmarksView();
  hideFilesView();
  hideHogsView();
  const panel = $("browser-settings");
  const menu = $("settings-menu");
  if (menu) menu.hidden = true;
  const button = $("settings-btn");
  if (button) {
    button.setAttribute("aria-expanded", "false");
    button.classList.remove("is-open");
  }
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  reportShareDrop();
}

function hideShell() {
  const panel = $("shell-view");
  if (!panel || panel.hidden) return;
  panel.hidden = true;
}

function pageSurfaceClear() {
  const shell = $("shell-view");
  const marks = $("bookmarks-view");
  const filesPage = $("files-view");
  const hogsPage = $("hogs-view");
  return home.hidden && $("browser-settings").hidden && (!shell || shell.hidden) && (!marks || marks.hidden) && (!filesPage || filesPage.hidden) && (!hogsPage || hogsPage.hidden);
}

function showBrowserSettings() {
  hideShell();
  hideBookmarksView();
  hideFilesView();
  hideHogsView();
  hideBookmarkRow();
  hideSuggestions();
  closePopovers();
  viewSeq += 1;
  home.hidden = true;
  status.hidden = true;
  frame.hidden = true;
  view.classList.remove("is-page");
  frame.removeAttribute("srcdoc");
  if (frame.getAttribute("src")) frame.src = "about:blank";
  parkNode();
  paintWorldButton();
  $("browser-settings").hidden = false;
  $("settings-btn").classList.add("is-open");
  reportView(false);
  desktopCommand("containers:list");
  requestAnimationFrame(reportShareDrop);
}

const SETTINGS_SECTIONS = ["general", "files", "containers", "networks", "tailscale", "mining"];

function applyHomeIntro() {
  const hero = document.querySelector("#home .home-hero");
  if (!hero) return;
  try {
    hero.hidden = localStorage.getItem("hog-intro-seen") === "1";
  } catch {
    hero.hidden = false;
  }
}

function markHomeIntro() {
  try {
    localStorage.setItem("hog-intro-seen", "1");
  } catch {
    // The new-tab hero stays until storage is available.
  }
  applyHomeIntro();
}

function normalizeSettingsPage(page) {
  if (page === "docker") return "containers";
  return SETTINGS_SECTIONS.includes(page) ? page : "containers";
}

function showSettingsPage(page) {
  if (page === "explorer") {
    showFilesView();
    return;
  }
  if (page === "hogs") {
    showHogsView();
    return;
  }
  const next = normalizeSettingsPage(page);
  const wasHidden = $("browser-settings").hidden;
  if (wasHidden) showBrowserSettings();
  for (const name of SETTINGS_SECTIONS) {
    const pane = $(`settings-${name}`);
    if (pane) pane.hidden = name !== next;
  }
  $("browser-settings").scrollTop = 0;
  const menu = $("settings-menu");
  if (menu) menu.hidden = true;
  $("settings-btn").setAttribute("aria-expanded", "false");
  $("settings-btn").classList.add("is-open");
  document.querySelectorAll("#settings-nav [data-area]").forEach((button) => {
    button.hidden = false;
  });
  markHomeIntro();
  document.querySelectorAll("#settings-menu [data-settings], #settings-nav [data-settings]").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.settings === next ? "page" : "false");
  });
  if (!wasHidden) {
    desktopCommand("containers:list");
    requestAnimationFrame(reportShareDrop);
  }
  if (next === "containers") refreshJellyfinLan();
  if (next === "networks") requestNetworks(networkRuntime);
  if (next === "files" || next === "tailscale") {
    desktopCommand("containers:share-status");
  }
  if (next === "files") renderFilesRoots();
  if (next === "tailscale") {
    desktopCommand("containers:samba-status");
    refreshPhoneApp();
  }
  if (next === "mining") refreshMining();
  if (next === "general") {
    desktopCommand("containers:browser-default");
    desktopCommand("containers:update-status");
  }
}

function paintWorldButton() {
  const button = $("world-btn");
  if (!button) return;
  const on = home.hidden === false;
  button.setAttribute("aria-pressed", on ? "true" : "false");
}

function showHome() {
  viewSeq += 1;
  hideBrowserSettings();
  hideShell();
  hideBookmarksView();
  hideFilesView();
  hideHogsView();
  hideBookmarkRow();
  hideSuggestions();
  closePopovers();
  home.hidden = false;
  frame.hidden = true;
  status.hidden = true;
  view.classList.remove("is-page");
  frame.removeAttribute("srcdoc");
  if (frame.getAttribute("src")) frame.src = "about:blank";
  parkNode();
  paintWorldButton();
  reportView(false);
}

function showStatus(message) {
  viewSeq += 1;
  hideBrowserSettings();
  hideShell();
  home.hidden = true;
  frame.hidden = true;
  status.hidden = false;
  view.classList.remove("is-page");
  statusText.textContent = message;
  frame.removeAttribute("srcdoc");
  parkNode();
  paintWorldButton();
  reportView(false);
}

function showNative() {
  viewSeq += 1;
  hideBrowserSettings();
  hideShell();
  home.hidden = true;
  status.hidden = true;
  frame.hidden = true;
  view.classList.add("is-page");
  frame.removeAttribute("srcdoc");
  if (frame.getAttribute("src")) frame.src = "about:blank";
  parkNode();
  paintWorldButton();
  reportView(true);
}

function showNode(frameUrl) {
  viewSeq += 1;
  hideBrowserSettings();
  hideShell();
  home.hidden = true;
  status.hidden = true;
  frame.hidden = true;
  view.classList.remove("is-page");
  nodeFrame.classList.add("is-front");
  nodeFrame.inert = false;
  let next = String(frameUrl || "");
  // Chromium serves the node page without the mining token. The preload
  // holds the socket. WebKit has no isolated world, so it keeps the token.
  if (next && window.__hogChromium) {
    try {
      const url = new URL(next);
      url.searchParams.set("hog_relay", "preload");
      next = url.href;
    } catch {
      /* keep the address the server returned */
    }
  }
  if (next && nodeFrame.getAttribute("src") !== next) nodeFrame.src = next;
  paintWorldButton();
  reportView(false);
}

function mountFrame(frameUrl) {
  const seq = ++viewSeq;
  hideShell();
  parkNode();
  frame.removeAttribute("srcdoc");
  if (!frameUrl) {
    frame.src = "about:blank";
    showStatus("Could not show that page");
    return;
  }
  frame.hidden = false;
  hideBrowserSettings();
  home.hidden = true;
  paintWorldButton();
  status.hidden = true;
  const next = String(frameUrl);
  const apply = () => {
    if (seq !== viewSeq) return;
    frame.src = next;
  };
  if (frame.getAttribute("src") === next) {
    frame.addEventListener("load", function once() {
      frame.removeEventListener("load", once);
      apply();
    });
    frame.src = "about:blank";
    return;
  }
  apply();
}

function updateNav() {
  const tab = activeTab();
  if (isNativeTab(tab) && tab.url) {
    $("back").disabled = !tab.canBack;
    $("forward").disabled = !tab.canForward;
  } else {
    $("back").disabled = !tab || tab.index <= 0;
    $("forward").disabled = !tab || tab.index < 0 || tab.index >= tab.stack.length - 1;
  }
  const loading = Boolean(tab && (loads.has(tab.id) || tab.loading));
  $("reload").hidden = loading;
  $("stop").hidden = !loading;
}

function renderShield(tab) {
  const title = $("shield-title");
  const copy = $("shield-copy");
  if (!title || !copy) return;
  if (tab?.kind === "shell") {
    title.textContent = "SSH";
    copy.textContent = "This tab is an SSH session into a container Hog started. It is not a web page, and the page cannot see it or the wallet.";
    return;
  }
  if (tab?.kind === "node") {
    title.textContent = tab.synced ? "Node synced" : "Node";
    copy.textContent = "The Warthog node keeps running while you use other tabs. It cannot read the wallet key. Node on the new-tab page turns green when the node says it is synced.";
    return;
  }
  if (!tab?.url) {
    title.textContent = "New tab";
    copy.textContent = "Open a page here, or use Iso for a tab with its own cookies and storage.";
    return;
  }
  const sandbox = window.__hogPageSandbox
    ? " The page runs in a sandboxed web process, separate from the wallet."
    : "";
  if (tab.isolated) {
    title.textContent = "Isolated";
    copy.textContent = `This tab has its own cookies and storage. It cannot read the wallet or your other tabs.${sandbox}`;
    return;
  }
  title.textContent = "Direct";
  copy.textContent = `This page loads at its real address. Cookies are shared with your other direct tabs. It cannot read the wallet.${sandbox}`;
}

function renderTabs() {
  const strip = $("tabstrip");
  strip.replaceChildren();
  for (const tab of tabs) {
    const wrap = document.createElement("div");
    wrap.className = `tab-wrap${tab.id === activeId ? " is-active" : ""}${tab.isolated ? " is-isolated" : ""}${tab.synced ? " is-synced" : ""}`;
    wrap.setAttribute("role", "tab");
    wrap.setAttribute("aria-selected", tab.id === activeId ? "true" : "false");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tab";
    button.textContent = tab.title || "New tab";
    button.title = tab.tip || tab.url || "New tab";
    button.addEventListener("click", () => selectTab(tab.id));
    const close = document.createElement("button");
    close.type = "button";
    close.className = "tab-x";
    close.setAttribute("aria-label", `Close ${tab.title || "tab"}`);
    close.textContent = "×";
    close.addEventListener("click", (event) => {
      event.stopPropagation();
      closeTab(tab.id);
    });
    wrap.append(button, close);
    strip.append(wrap);
  }
}

function renderTab() {
  const tab = activeTab();
  if (!tab) return;
  addressInput.value = tab.url || "";
  document.title = tab.url && tab.title ? `${tab.title} — Hog` : "Hog";
  const surface = tab.kind === "node" ? nodeFrame : frame;
  surface.style.zoom = String(tab.zoom || 1);
  paintZoom(tab);
  updateStar();
  updateNav();
  renderShield(tab);
  if (tab.kind === "shell") {
    showShell(tab);
    return;
  }
  if (isNativeTab(tab)) {
    if (tab.status) {
      showStatus(tab.status);
      return;
    }
    if (tab.url) {
      showNative();
      return;
    }
    showHome();
    return;
  }
  if (tab.kind === "node") {
    if (tab.status) {
      showStatus(tab.status);
      return;
    }
    if (tab.frameUrl) {
      showNode(tab.frameUrl);
      return;
    }
    showHome();
    return;
  }
  if (tab.status) {
    showStatus(tab.status);
    return;
  }
  if (tab.frameUrl) {
    mountFrame(tab.frameUrl);
    return;
  }
  showHome();
}

function selectTab(id) {
  if (id === activeId) return;
  activeId = id;
  renderTabs();
  renderTab();
}

function createTab({ activate = true, kind = "", isolated = false, title = "" } = {}) {
  const tab = {
    id: tabSeq++,
    kind,
    isolated: Boolean(isolated) && kind !== "node" && kind !== "shell",
    title: title || (kind === "node" ? "Node" : "New tab"),
    url: "",
    frameUrl: "",
    status: "",
    stack: [],
    index: -1,
    zoom: 1,
    canBack: false,
    canForward: false,
    loading: false,
    synced: false,
  };
  tabs.push(tab);
  if (activate) activeId = tab.id;
  renderTabs();
  if (activate) renderTab();
  return tab;
}

function closeTab(id) {
  const index = tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return;
  if (tabs[index].kind === "node") {
    parkNode();
    if (nodeFrame.getAttribute("src")) nodeFrame.src = "about:blank";
    setNodeSynced(false);
  } else if (tabs[index].kind === "shell") {
    closeShell(tabs[index].id);
  } else if (isNativeTab(tabs[index])) {
    desktopCommand(`drop:${tabs[index].id}`);
  }
  abortLoad(id);
  bump(id);
  const wasActive = id === activeId;
  tabs.splice(index, 1);
  if (!tabs.length) {
    createTab();
    return;
  }
  if (wasActive) activeId = tabs[Math.min(index, tabs.length - 1)].id;
  renderTabs();
  if (wasActive) renderTab();
}

function cycleTab(step) {
  if (tabs.length < 2) return;
  const index = tabs.findIndex((tab) => tab.id === activeId);
  const next = (index + step + tabs.length) % tabs.length;
  selectTab(tabs[next].id);
}

function applyEntry(entry) {
  const tab = activeTab();
  if (!tab || !entry) return;
  tab.url = entry.url || "";
  tab.title = entry.title || (entry.url ? hostOf(entry.url) : "New tab");
  tab.frameUrl = entry.frameUrl || "";
  tab.status = "";
  tab.method = entry.method || "";
  tab.fields = entry.fields || null;
  renderTabs();
  renderTab();
}

function goBack() {
  const tab = activeTab();
  if (!tab) return;
  if (isNativeTab(tab)) {
    if (!tab.canBack) return;
    desktopCommand(`back:${tab.id}`);
    return;
  }
  if (tab.index <= 0) return;
  abortLoad(tab.id);
  bump(tab.id);
  tab.index -= 1;
  applyEntry(tab.stack[tab.index]);
}

function goForward() {
  const tab = activeTab();
  if (!tab) return;
  if (isNativeTab(tab)) {
    if (!tab.canForward) return;
    desktopCommand(`fwd:${tab.id}`);
    return;
  }
  if (tab.index >= tab.stack.length - 1) return;
  abortLoad(tab.id);
  bump(tab.id);
  tab.index += 1;
  applyEntry(tab.stack[tab.index]);
}

function goHome() {
  const tab = activeTab();
  if (!tab) return;
  if (tab.kind === "node" || tab.kind === "shell") {
    createTab();
    return;
  }
  abortLoad(tab.id);
  bump(tab.id);
  const current = tab.stack[tab.index];
  tab.url = "";
  tab.title = "New tab";
  tab.frameUrl = "";
  tab.status = "";
  if (!current || current.url) {
    tab.stack.splice(tab.index + 1);
    tab.stack.push({ url: "", title: "New tab", frameUrl: "" });
    tab.index = tab.stack.length - 1;
  }
  renderTabs();
  renderTab();
}

function setZoom(next) {
  const tab = activeTab();
  if (!tab) return;
  tab.zoom = Math.min(2, Math.max(0.5, Math.round(next * 20) / 20));
  if (isNativeTab(tab)) desktopCommand(`zoom:${tab.id}:${tab.zoom}`);
  else {
    const surface = tab.kind === "node" ? nodeFrame : frame;
    surface.style.zoom = String(tab.zoom);
  }
  paintZoom(tab);
}

function paintZoom(tab) {
  const label = $("zoom-label");
  if (label) label.textContent = `${Math.round((tab?.zoom || 1) * 100)}%`;
}

function readList(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "null");
    return Array.isArray(raw) ? raw : null;
  } catch {
    return null;
  }
}

// ---------- Bookmarks and favorites (one store, see bookmarks-store.js) ----------

let bmStore = null;
const bmState = { view: "all", query: "", sort: "manual", editing: null, dragId: "", favDragId: "" };

function bmLoad() {
  if (bmStore) return bmStore;
  const { store, backup } = loadBookmarkStore(localStorage);
  bmStore = store;
  // First run after the upgrade: also keep a copy of the old list on disk.
  if (backup) desktopCommand(`bookmarks:backup:${backup}`);
  return bmStore;
}

function bmCommit(next) {
  bmStore = next;
  saveBookmarkStore(localStorage, next);
  renderBookmarks();
}

function bookmarks() {
  return bmLoad().items;
}

function bmFaviconUrl(url) {
  return `/api/favicon?url=${encodeURIComponent(url)}`;
}

// Letter badges use the theme accents only: Warthog gold, brand blue (lifted for dark), brand gray.
const BM_TILE_COLORS = ["#fdb913", "#7fb2e5", "#e9e9e9"];

function bmLetterTile(item, className) {
  const host = bmHost(item.url);
  const letter = (item.title || host || "?").replace(/^[^\p{L}\p{N}]+/u, "").charAt(0).toUpperCase() || "•";
  let hash = 0;
  for (const ch of host) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  const tile = document.createElement("span");
  tile.className = `${className} bm-letter`;
  tile.textContent = letter;
  tile.style.setProperty("--tile", BM_TILE_COLORS[hash % BM_TILE_COLORS.length]);
  tile.setAttribute("aria-hidden", "true");
  return tile;
}

function bmIcon(item, className = "bm-icon") {
  const wrap = document.createElement("span");
  wrap.className = `${className}-wrap`;
  const tile = bmLetterTile(item, className);
  wrap.append(tile);
  if (!/^https?:/i.test(item.url)) return wrap;
  const img = document.createElement("img");
  img.className = className;
  img.alt = "";
  img.decoding = "async";
  img.width = 32;
  img.height = 32;
  img.hidden = true;
  img.addEventListener("load", () => {
    if (img.naturalWidth > 0) {
      img.hidden = false;
      tile.hidden = true;
    }
  });
  img.addEventListener("error", () => img.remove());
  img.src = bmFaviconUrl(item.url);
  wrap.append(img);
  return wrap;
}

function bmHost(url) {
  return bookmarkHost(url);
}

// Chrome strip: favorites as compact chips.
function renderFavoriteStrip() {
  const bar = $("bookmarks");
  if (!bar) return;
  bar.replaceChildren();
  for (const item of bookmarkFavorites(bmLoad())) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = `${item.title}\n${item.url}`;
    button.append(bmIcon(item, "chip-icon"));
    const label = document.createElement("span");
    label.textContent = item.title || bmHost(item.url);
    button.append(label);
    button.addEventListener("click", () => openUrl(item.url));
    bar.append(button);
  }
}

// Home: favorites grid with reorder, edit, and remove.
function renderFavGrid() {
  const grid = $("fav-grid");
  if (!grid) return;
  grid.replaceChildren();
  const favs = bookmarkFavorites(bmLoad());
  favs.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "fav-tile";
    li.draggable = true;
    li.dataset.id = item.id;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "fav-open";
    open.title = `${item.title}\n${item.url}`;
    open.append(bmIcon(item, "fav-icon"));
    const name = document.createElement("span");
    name.className = "fav-name";
    name.textContent = item.title || bmHost(item.url);
    const host = document.createElement("small");
    host.className = "fav-host";
    host.textContent = bmHost(item.url);
    open.append(name, host);
    open.addEventListener("click", () => openUrl(item.url));
    const tools = document.createElement("div");
    tools.className = "fav-tools";
    const mk = (label, text, handler, disabled = false) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "fav-tool";
      button.textContent = text;
      button.setAttribute("aria-label", `${label} ${item.title}`);
      button.title = label;
      button.disabled = disabled;
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        handler();
      });
      return button;
    };
    tools.append(
      mk("Move left", "‹", () => bmCommit(moveFavoriteTo(bmLoad(), item.id, index - 1)), index === 0),
      mk("Move right", "›", () => bmCommit(moveFavoriteTo(bmLoad(), item.id, index + 1)), index === favs.length - 1),
      mk("Edit", "✎", () => showBookmarksView({ edit: item.id })),
      mk("Remove from Favorites", "×", () => {
        bmCommit(updateBookmarkEntry(bmLoad(), item.id, { favorite: false }));
      }),
    );
    li.append(open, tools);
    li.addEventListener("dragstart", (event) => {
      bmState.favDragId = item.id;
      li.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.url);
    });
    li.addEventListener("dragend", () => {
      bmState.favDragId = "";
      li.classList.remove("is-dragging");
      grid.querySelectorAll(".is-drop").forEach((el) => el.classList.remove("is-drop"));
    });
    li.addEventListener("dragover", (event) => {
      if (!bmState.favDragId || bmState.favDragId === item.id) return;
      event.preventDefault();
      li.classList.add("is-drop");
    });
    li.addEventListener("dragleave", () => li.classList.remove("is-drop"));
    li.addEventListener("drop", (event) => {
      event.preventDefault();
      const id = bmState.favDragId;
      bmState.favDragId = "";
      if (id && id !== item.id) bmCommit(moveFavoriteTo(bmLoad(), id, index));
    });
    grid.append(li);
  });
  const add = document.createElement("li");
  add.className = "fav-tile fav-add";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "fav-open";
  addButton.innerHTML = '<span class="fav-icon-wrap"><span class="fav-icon bm-letter fav-plus" aria-hidden="true">+</span></span><span class="fav-name">Add favorite</span><small class="fav-host">or pick from Bookmarks</small>';
  addButton.addEventListener("click", () => showBookmarksView({ add: true, favorite: true }));
  add.append(addButton);
  grid.append(add);
  $("favs-hint").hidden = favs.length < 2;
}

function updateStar() {
  const tab = activeTab();
  const url = tab?.url || "";
  const saved = url ? findBookmarkByUrl(bmLoad(), url) : null;
  const on = Boolean(saved);
  const star = $("star");
  star.disabled = !url || !bookmarkSafeUrl(url);
  star.classList.toggle("star-on", on);
  star.textContent = on ? "★" : "☆";
  star.setAttribute("aria-pressed", on ? "true" : "false");
  const row = $("bookmark-row");
  if (row && !row.hidden && (!saved || saved.id !== row.dataset.id)) hideBookmarkRow();
}

function fillFolderSelect(select, selected) {
  select.replaceChildren();
  for (const folder of bookmarkFolderTree(bmLoad())) {
    const option = document.createElement("option");
    option.value = folder.id;
    option.textContent = `${"\u2003".repeat(folder.depth)}${folder.name}`;
    if (folder.id === selected) option.selected = true;
    select.append(option);
  }
}

// Ctrl+D or the star: save the page, then offer favorite, folder, edit, remove in a row under the toolbar.
function toggleBookmark() {
  const tab = activeTab();
  if (!tab?.url || !bookmarkSafeUrl(tab.url)) return;
  let item = findBookmarkByUrl(bmLoad(), tab.url);
  if (!item) {
    const result = addBookmarkEntry(bmLoad(), { title: tab.title || bmHost(tab.url), url: tab.url });
    bmCommit(result.store);
    item = result.item;
    showBookmarkRow(item, "Bookmarked");
  } else {
    showBookmarkRow(item, "Already bookmarked");
  }
  updateStar();
}

function showBookmarkRow(item, heading) {
  const row = $("bookmark-row");
  row.dataset.id = item.id;
  $("bookmark-row-title").textContent = heading;
  $("bookmark-row-name").textContent = item.title;
  $("bookmark-row-name").title = item.url;
  fillFolderSelect($("bookmark-row-folder"), item.folder);
  const fav = $("bookmark-row-fav");
  fav.setAttribute("aria-pressed", item.favorite ? "true" : "false");
  fav.textContent = item.favorite ? "★ Favorite" : "☆ Favorite";
  row.hidden = false;
  syncPageView();
  try { $("bookmark-row-done").focus({ preventScroll: true }); } catch { /* ignore */ }
}

function hideBookmarkRow() {
  const row = $("bookmark-row");
  if (!row || row.hidden) return;
  row.hidden = true;
  syncPageView();
}

function bookmarkRowItem() {
  const id = $("bookmark-row").dataset.id;
  return bmLoad().items.find((item) => item.id === id) || null;
}

// ---------- hog://files ----------

let filesView = null;

function files() {
  if (!filesView) {
    filesView = createFilesView({
      desktopCommand: (command) => desktopCommand(command),
      openSettings: (page) => showSettingsPage(page),
      copyText: (text) => copyPlainText(text),
    });
  }
  return filesView;
}

function filesViewOpen() {
  return Boolean(filesView && filesView.isOpen());
}

let hogsView = null;

function hogs() {
  if (!hogsView) hogsView = createHogsView({ openUrl: (url) => openUrl(url) });
  return hogsView;
}

function hogsViewOpen() {
  return Boolean(hogsView && hogsView.isOpen());
}

function hideHogsView() {
  if (!hogsViewOpen()) return;
  hogsView.close();
  if (/^hog:\/\/hogs/i.test(addressInput.value)) addressInput.value = activeTab()?.url || "";
}

function showHogsView() {
  hideShell();
  hideSuggestions();
  closePopovers();
  hideBrowserSettings();
  hideBookmarkRow();
  hideFilesView();
  hideBookmarksView();
  viewSeq += 1;
  home.hidden = true;
  paintWorldButton();
  status.hidden = true;
  frame.hidden = true;
  $("view").classList.remove("is-page");
  frame.removeAttribute("srcdoc");
  if (frame.getAttribute("src")) frame.src = "about:blank";
  parkNode();
  addressInput.value = "hog://hogs";
  markHomeIntro();
  hogs().open().catch((error) => showToast(error.message || "Hogs did not open.", "error"));
  reportView(false);
  requestAnimationFrame(() => {
    if (hogsViewOpen()) reportView(false);
    requestAnimationFrame(() => { if (hogsViewOpen()) reportView(false); });
  });
}

function hideFilesView() {
  if (!filesViewOpen()) return;
  filesView.close();
  if (/^hog:\/\/files/i.test(addressInput.value)) addressInput.value = activeTab()?.url || "";
}

function showFilesView(target = {}) {
  hideShell();
  hideSuggestions();
  closePopovers();
  hideBrowserSettings();
  hideHogsView();
  hideBookmarkRow();
  viewSeq += 1;
  home.hidden = true;
  paintWorldButton();
  status.hidden = true;
  frame.hidden = true;
  $("view").classList.remove("is-page");
  frame.removeAttribute("srcdoc");
  if (frame.getAttribute("src")) frame.src = "about:blank";
  parkNode();
  addressInput.value = "hog://files";
  markHomeIntro();
  files().open(target).catch((error) => showToast(error.message || "Files did not open.", "error"));
  reportView(false);
  // Same as hog://bookmarks: later frames must keep the page view hidden.
  requestAnimationFrame(() => {
    if (filesViewOpen()) reportView(false);
    requestAnimationFrame(() => { if (filesViewOpen()) reportView(false); });
  });
}

async function copyPlainText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

async function filesApi(route, { method = "GET", body } = {}) {
  const init = { method, headers: {}, credentials: "same-origin", cache: "no-store" };
  if (method !== "GET") init.headers["x-hog-files"] = "1";
  if (body !== undefined) {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`/api/files/${route}`, init);
  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok || data.ok === false) throw new Error(data.error || `Files answered ${response.status}.`);
  return data;
}

function filesRootStatus(message, error = false) {
  const box = $("files-root-status");
  if (!box) return;
  box.textContent = message || "";
  box.classList.toggle("error", Boolean(error));
}

function paintFilesRoots(roots) {
  const list = $("files-roots-list");
  if (!list) return;
  list.replaceChildren();
  for (const root of roots) {
    const row = document.createElement("li");
    const text = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = root.name;
    const path = document.createElement("small");
    path.textContent = root.ok === false ? `${root.path} · ${root.error || "offline"}` : root.path;
    text.append(name, path);
    row.append(text);
    const open = document.createElement("button");
    open.type = "button";
    open.className = "tiny";
    open.textContent = "Open";
    open.addEventListener("click", () => showFilesView({ root: root.id, path: "" }));
    row.append(open);
    if (!root.builtin) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "tiny";
      remove.textContent = "Remove";
      remove.title = "Take it out of Files. Nothing on disk is deleted.";
      remove.addEventListener("click", async () => {
        try {
          const data = await filesApi("roots", { method: "POST", body: { action: "remove", id: root.id } });
          paintFilesRoots(data.roots || []);
          filesRootStatus(`Removed ${root.name} from Files. Its files are untouched.`);
          if (filesView) filesView.refreshRoots();
        } catch (error) {
          filesRootStatus(error.message, true);
        }
      });
      row.append(remove);
    }
    list.append(row);
  }
}

async function renderFilesRoots() {
  try {
    const data = await filesApi("roots");
    paintFilesRoots(data.roots || []);
  } catch (error) {
    filesRootStatus(error.message, true);
  }
}

async function addFilesRoot(path) {
  const text = String(path || "").trim();
  if (!text) {
    filesRootStatus("Type a folder path, or press Browse.", true);
    return;
  }
  try {
    const data = await filesApi("roots", { method: "POST", body: { action: "add", path: text } });
    paintFilesRoots(data.roots || []);
    const added = (data.roots || []).find((root) => root.id === data.added);
    filesRootStatus(added ? `Added ${added.name}. It shows in hog://files.` : "Added.");
    const input = $("files-root-path");
    if (input) input.value = "";
    if (filesView) filesView.refreshRoots();
  } catch (error) {
    filesRootStatus(error.message, true);
  }
}

window.__hogFilesRoot = (path) => {
  if (typeof path === "string") addFilesRoot(path);
};

window.__hogFilesSaved = (name) => {
  if (typeof name === "string" && name) showToast(`Saved ${name}.`);
};

// Page downloads. Hog saves them to ~/Downloads and reports here.
const DOWNLOAD_STATES = new Set(["started", "progress", "done", "failed", "cancelled"]);
const downloadToasts = new Map();

function downloadSizeText(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function downloadText(payload) {
  const name = String(payload.name || "download").slice(0, 120);
  const size = downloadSizeText(payload.received);
  if (payload.state === "done") return `Saved ${name} to Downloads${size ? ` (${size})` : ""}.`;
  if (payload.state === "failed") return `${name} did not download. ${String(payload.error || "").slice(0, 160)}`.trim();
  if (payload.state === "cancelled") return `Stopped downloading ${name}.`;
  const pct = Math.max(0, Math.min(100, Math.round((Number(payload.progress) || 0) * 100)));
  return `Downloading ${name}… ${pct}%${size ? ` · ${size}` : ""}`;
}

window.__hogDownload = (payload) => {
  if (!payload || typeof payload !== "object") return;
  const id = String(payload.id || "");
  if (!/^\d{1,9}$/.test(id) || !DOWNLOAD_STATES.has(payload.state)) return;
  const host = $("hog-toasts");
  if (!host) return;
  let entry = downloadToasts.get(id);
  if (!entry) {
    const item = document.createElement("div");
    item.className = "hog-toast hog-download is-ok";
    item.setAttribute("role", "status");
    const text = document.createElement("div");
    text.className = "hog-download-text";
    const bar = document.createElement("div");
    bar.className = "hog-download-bar";
    const fill = document.createElement("div");
    fill.className = "hog-download-fill";
    bar.append(fill);
    const actions = document.createElement("div");
    actions.className = "hog-download-actions";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hog-download-button";
    actions.append(button);
    item.append(text, bar, actions);
    host.append(item);
    entry = { item, text, bar, fill, button, timer: 0 };
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      if (action === "show" || action === "cancel") desktopCommand(`download:${action}:${id}`);
      if (action === "cancel") button.disabled = true;
    });
    downloadToasts.set(id, entry);
  }
  entry.text.textContent = downloadText(payload);
  const finished = payload.state === "done" || payload.state === "failed" || payload.state === "cancelled";
  entry.item.classList.toggle("is-error", payload.state === "failed");
  entry.item.classList.toggle("is-ok", payload.state !== "failed");
  entry.bar.hidden = finished;
  entry.fill.style.width = `${Math.max(2, Math.min(100, (Number(payload.progress) || 0) * 100))}%`;
  if (payload.state === "done") {
    entry.button.textContent = "Show in folder";
    entry.button.dataset.action = "show";
    entry.button.disabled = false;
    entry.button.hidden = false;
  } else if (finished) {
    entry.button.hidden = true;
  } else {
    entry.button.textContent = "Cancel";
    entry.button.dataset.action = "cancel";
    entry.button.hidden = false;
  }
  if (finished && !entry.timer) {
    entry.timer = setTimeout(() => {
      entry.item.classList.add("is-out");
      setTimeout(() => { entry.item.remove(); downloadToasts.delete(id); }, 600);
    }, payload.state === "done" ? 12000 : 6000);
  }
};

function bindFilesSettings() {
  const form = $("files-root-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    addFilesRoot($("files-root-path").value);
  });
  $("files-root-browse").addEventListener("click", () => {
    if (window.__hogDesktop) desktopCommand("files:pick-root");
    else filesRootStatus("Type the folder path. The folder picker needs the Hog app.", true);
  });
  $("files-open").addEventListener("click", () => showFilesView());
}

// ---------- Samba (tailnet network drive) ----------

let sambaState = null;
let sambaBusy = false;

function sambaMessage(text, error = false) {
  const box = $("samba-error");
  if (!box) return;
  box.textContent = text || "";
  box.classList.toggle("is-notice", !error && Boolean(text));
}

function paintSambaCard() {
  const card = $("samba-card");
  if (!card) return;
  const samba = sambaState || {};
  const stateText = $("samba-state");
  const toggle = $("samba-toggle");
  const user = $("samba-user");
  if (user && document.activeElement !== user && samba.user) user.value = samba.user;
  const pass = $("samba-pass");
  if (pass) pass.placeholder = samba.passwordSet ? "Saved. Type to change it" : "8 characters or more";
  if (sambaBusy) {
    stateText.textContent = "Working…";
  } else if (samba.running) {
    stateText.textContent = `On. ~/hog-shares is shared as “${samba.share || "hog-shares"}” on ${samba.ip || "the Tailscale address"} and 127.0.0.1 only. Sign in as ${samba.user}.`;
  } else if (samba.enabled) {
    stateText.textContent = "Samba was on but is not running. Turn it on again once Tailscale is up.";
  } else {
    stateText.textContent = "Off. Turn it on to open ~/hog-shares as a drive on your phone or another computer in your tailnet.";
  }
  toggle.textContent = samba.running ? "Turn off" : samba.exists ? "Turn on" : "Download and turn on";
  toggle.classList.toggle("primary", !samba.running && !samba.exists);
  if (sambaBusy) setStatusPill("samba-pill", "Working", "warn");
  else if (samba.running) setStatusPill("samba-pill", "On", "ok");
  else if (samba.enabled) setStatusPill("samba-pill", "Stopped", "warn");
  else setStatusPill("samba-pill", "Off", "muted");
  toggle.disabled = sambaBusy || (!samba.running && (!samba.user || !samba.passwordSet));
  toggle.title = !samba.user || !samba.passwordSet ? "Save a user and password first." : "";
  card.classList.toggle("is-on", Boolean(samba.running));
  const list = $("samba-links");
  list.replaceChildren();
  list.hidden = !samba.running;
  if (samba.running) {
    for (const link of smbLinks({ dns: samba.dns, ip: samba.ip, share: samba.share || "hog-shares" })) {
      const row = document.createElement("li");
      const label = document.createElement("small");
      label.textContent = link.label;
      const code = document.createElement("code");
      code.textContent = link.value;
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "tiny";
      copy.textContent = "Copy";
      copy.addEventListener("click", () => {
        copyPlainText(link.value);
        copy.textContent = "Copied";
        setTimeout(() => { copy.textContent = "Copy"; }, 1500);
      });
      row.append(label, code, copy);
      list.append(row);
    }
  }
}

window.__hogSamba = (payload) => {
  if (!payload || typeof payload !== "object") return;
  if (payload.imagePull && payload.imagePull.status) {
    sambaMessage(`${payload.imagePull.status} ${payload.imagePull.image || ""}`.trim());
    return;
  }
  sambaBusy = false;
  if (payload.samba) sambaState = payload.samba;
  if (payload.error) sambaMessage(payload.error, true);
  else sambaMessage(payload.notice || "");
  paintSambaCard();
  if (filesView) filesView.onSamba(payload);
};

function bindSambaCard() {
  const form = $("samba-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const user = $("samba-user").value.trim();
    const password = $("samba-pass").value;
    if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(user)) {
      sambaMessage("Use a user name of lowercase letters, digits, - or _, starting with a letter.", true);
      return;
    }
    if (password && (password.length < 8 || password.length > 128 || /[\r\n\0]/.test(password))) {
      sambaMessage("Use a password of 8 to 128 characters, on one line.", true);
      return;
    }
    if (!password && !(sambaState && sambaState.passwordSet)) {
      sambaMessage("Type a password.", true);
      return;
    }
    sambaBusy = true;
    paintSambaCard();
    desktopCommand(`containers:samba-save:${JSON.stringify(password ? { user, password } : { user })}`);
    $("samba-pass").value = "";
  });
  wirePhoneCard();
  wireJellyfinLan();
  $("samba-toggle").addEventListener("click", () => {
    const on = !(sambaState && sambaState.running);
    sambaBusy = true;
    sambaMessage(on ? "Starting Samba…" : "Stopping Samba…");
    paintSambaCard();
    desktopCommand(on ? "containers:samba-on" : "containers:samba-off");
  });
  paintSambaCard();
}

// ---------- hog://bookmarks ----------

function bookmarksViewOpen() {
  const panel = $("bookmarks-view");
  return Boolean(panel && !panel.hidden);
}

function hideBookmarksView() {
  const panel = $("bookmarks-view");
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  $("bookmarks-btn")?.classList.remove("is-open");
  if (addressInput.value === "hog://bookmarks") addressInput.value = activeTab()?.url || "";
  const more = $("bm-more-menu");
  if (more) more.hidden = true;
}

function showBookmarksView({ view, edit, add, favorite } = {}) {
  hideShell();
  hideSuggestions();
  closePopovers();
  hideBrowserSettings();
  hideBookmarkRow();
  viewSeq += 1;
  home.hidden = true;
  paintWorldButton();
  status.hidden = true;
  frame.hidden = true;
  $("view").classList.remove("is-page");
  frame.removeAttribute("srcdoc");
  if (frame.getAttribute("src")) frame.src = "about:blank";
  parkNode();
  $("bookmarks-view").hidden = false;
  $("bookmarks-btn")?.classList.add("is-open");
  addressInput.value = "hog://bookmarks";
  markHomeIntro();
  if (view) bmState.view = view;
  if (!bmViewValid(bmState.view)) bmState.view = "all";
  bmState.editing = null;
  $("bm-editor").hidden = true;
  $("bm-rename-form").hidden = true;
  renderBookmarksPage();
  if (edit) openBookmarkEditor(edit);
  else if (add) openBookmarkEditor(null, { favorite: Boolean(favorite) });
  else {
    $("bookmarks-view").scrollTop = 0;
    try { $("bm-search").focus({ preventScroll: true }); } catch { $("bm-search").focus(); }
  }
  reportView(false);
  // Earlier syncPageView calls queue a frame that may still say "show the page".
  // Run after them so the page view stays hidden behind hog://bookmarks.
  requestAnimationFrame(() => {
    if (bookmarksViewOpen()) reportView(false);
    requestAnimationFrame(() => { if (bookmarksViewOpen()) reportView(false); });
  });
}

function bmViewValid(view) {
  return view === "all" || view === "favorites" || bmLoad().folders.some((folder) => folder.id === view);
}

function bmViewTitle(view) {
  if (view === "all") return "All bookmarks";
  if (view === "favorites") return "Favorites";
  return bmLoad().folders.find((folder) => folder.id === view)?.name || "Bookmarks";
}

function renderBookmarksPage() {
  if (!bookmarksViewOpen()) return;
  const store = bmLoad();
  if (!bmViewValid(bmState.view)) bmState.view = "all";
  const view = bmState.view;
  const isFolder = view !== "all" && view !== "favorites";
  $("bm-count-all").textContent = String(store.items.length);
  $("bm-count-fav").textContent = String(bookmarkFavorites(store).length);
  $("bm-views").querySelectorAll("[data-bm-view]").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.bmView === view ? "page" : "false");
  });
  const folderList = $("bm-folders");
  folderList.replaceChildren();
  for (const folder of bookmarkFolderTree(store)) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.bmView = folder.id;
    button.style.setProperty("--depth", String(folder.depth));
    button.setAttribute("aria-current", folder.id === view ? "page" : "false");
    const glyph = document.createElement("span");
    glyph.className = "bm-glyph";
    glyph.textContent = folder.id === BOOKMARK_ROOT ? "◆" : "▸";
    const name = document.createElement("span");
    name.className = "bm-name";
    name.textContent = folder.name;
    const count = document.createElement("small");
    count.textContent = String(store.items.filter((item) => item.folder === folder.id).length);
    button.append(glyph, name, count);
    // Drop a bookmark row on a folder to move it there.
    button.addEventListener("dragover", (event) => {
      if (!bmState.dragId) return;
      event.preventDefault();
      button.classList.add("is-drop");
    });
    button.addEventListener("dragleave", () => button.classList.remove("is-drop"));
    button.addEventListener("drop", (event) => {
      event.preventDefault();
      button.classList.remove("is-drop");
      const id = bmState.dragId;
      bmState.dragId = "";
      if (!id) return;
      bmCommit(updateBookmarkEntry(bmLoad(), id, { folder: folder.id }));
      bmStatus(`Moved to ${folder.name}.`);
    });
    folderList.append(button);
  }
  $("bm-title").textContent = bmViewTitle(view);
  $("bm-path").textContent = isFolder && view !== BOOKMARK_ROOT ? bookmarkFolderPath(store, view) : "";
  document.querySelectorAll("#bm-more-menu .bm-folder-only").forEach((li) => {
    li.hidden = !isFolder || view === BOOKMARK_ROOT;
  });
  const sortSelect = $("bm-sort");
  if (sortSelect.value !== bmState.sort) sortSelect.value = bmState.sort;
  const items = listBookmarkEntries(store, {
    view,
    query: bmState.query,
    sort: bmState.sort,
    deep: Boolean(bmState.query) && isFolder,
  });
  const manual = bmState.sort === "manual" && !bmState.query;
  const list = $("bm-list");
  list.replaceChildren();
  items.forEach((item, index) => list.append(bookmarkRow(item, { index, total: items.length, manual, view })));
  const empty = $("bm-empty");
  if (items.length) {
    empty.hidden = true;
  } else {
    empty.hidden = false;
    empty.textContent = bmState.query
      ? "Nothing matches that filter."
      : view === "favorites"
        ? "No favorites yet. Star a bookmark (☆) to pin it to the new tab page and the toolbar."
        : "No bookmarks here yet. Press Ctrl+D on any page, use + Add bookmark, or import an HTML file from the ⋯ menu.";
  }
}

function bookmarkRow(item, { index, total, manual, view }) {
  const store = bmLoad();
  const li = document.createElement("li");
  li.className = `bm-row${item.favorite ? " is-fav" : ""}`;
  li.dataset.id = item.id;
  li.draggable = true;
  li.addEventListener("dragstart", (event) => {
    bmState.dragId = item.id;
    li.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.url);
  });
  li.addEventListener("dragend", () => {
    bmState.dragId = "";
    li.classList.remove("is-dragging");
  });
  const open = document.createElement("button");
  open.type = "button";
  open.className = "bm-open";
  open.title = item.url;
  open.append(bmIcon(item, "bm-icon"));
  const text = document.createElement("span");
  text.className = "bm-text";
  const title = document.createElement("span");
  title.className = "bm-row-title";
  title.textContent = item.title;
  const url = document.createElement("small");
  url.className = "bm-row-url";
  url.textContent = item.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  text.append(title, url);
  open.append(text);
  open.addEventListener("click", () => openUrl(item.url));
  const meta = document.createElement("span");
  meta.className = "bm-row-meta";
  if (view === "all" || view === "favorites" || bmState.query) {
    const chip = document.createElement("span");
    chip.className = "bm-chip";
    chip.textContent = store.folders.find((folder) => folder.id === item.folder)?.name || "Bookmarks";
    meta.append(chip);
  }
  const tools = document.createElement("span");
  tools.className = "bm-tools";
  const mk = (label, glyph, handler, { disabled = false, pressed } = {}) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bm-tool";
    button.textContent = glyph;
    button.title = label;
    button.setAttribute("aria-label", `${label}: ${item.title}`);
    if (pressed !== undefined) button.setAttribute("aria-pressed", pressed ? "true" : "false");
    button.disabled = disabled;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      handler();
    });
    return button;
  };
  tools.append(mk(item.favorite ? "Remove from Favorites" : "Add to Favorites", item.favorite ? "★" : "☆", () => {
    bmCommit(toggleBookmarkFavorite(bmLoad(), item.id));
  }, { pressed: item.favorite }));
  if (manual && view === "favorites") {
    tools.append(
      mk("Move up", "↑", () => bmCommit(moveFavoriteTo(bmLoad(), item.id, index - 1)), { disabled: index === 0 }),
      mk("Move down", "↓", () => bmCommit(moveFavoriteTo(bmLoad(), item.id, index + 1)), { disabled: index === total - 1 }),
    );
  } else if (manual && view !== "all") {
    tools.append(
      mk("Move up", "↑", () => bmCommit(nudgeBookmarkEntry(bmLoad(), item.id, -1)), { disabled: index === 0 }),
      mk("Move down", "↓", () => bmCommit(nudgeBookmarkEntry(bmLoad(), item.id, 1)), { disabled: index === total - 1 }),
    );
  }
  const move = document.createElement("select");
  move.className = "bm-move";
  move.setAttribute("aria-label", `Move ${item.title} to folder`);
  move.title = "Move to folder";
  fillFolderSelect(move, item.folder);
  move.addEventListener("change", () => {
    const folder = bmLoad().folders.find((entry) => entry.id === move.value);
    bmCommit(updateBookmarkEntry(bmLoad(), item.id, { folder: move.value }));
    if (folder) bmStatus(`Moved “${item.title}” to ${folder.name}.`);
  });
  tools.append(
    move,
    mk("Edit", "✎", () => openBookmarkEditor(item.id)),
    mk("Delete", "🗑", () => deleteBookmarkWithUndo(item.id)),
  );
  meta.append(tools);
  li.append(open, meta);
  return li;
}

let bmUndo = null;
function deleteBookmarkWithUndo(id) {
  const before = bmLoad();
  const item = before.items.find((entry) => entry.id === id);
  if (!item) return;
  bmUndo = before;
  bmCommit(removeBookmarkEntry(before, id));
  bmStatus(`Deleted “${item.title}”.`, { undo: true });
}

let bmStatusTimer = 0;
function bmStatus(message, { undo = false, error = false } = {}) {
  const line = $("bm-status");
  if (!line) return;
  clearTimeout(bmStatusTimer);
  line.replaceChildren();
  line.classList.toggle("is-error", error);
  if (!message) return;
  line.append(document.createTextNode(message));
  if (undo && bmUndo) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tiny bm-undo";
    button.textContent = "Undo";
    button.addEventListener("click", () => {
      if (!bmUndo) return;
      bmCommit(bmUndo);
      bmUndo = null;
      bmStatus("Restored.");
    });
    line.append(" ", button);
  }
  bmStatusTimer = setTimeout(() => {
    line.replaceChildren();
    if (undo) bmUndo = null;
  }, undo ? 12000 : 6000);
}

function openBookmarkEditor(id, { favorite = false } = {}) {
  const store = bmLoad();
  const item = id ? store.items.find((entry) => entry.id === id) : null;
  bmState.editing = item ? item.id : "new";
  $("bm-editor-title").textContent = item ? "Edit bookmark" : "Add bookmark";
  $("bm-edit-title").value = item ? item.title : "";
  const tab = activeTab();
  const suggest = !item && tab?.url && bookmarkSafeUrl(tab.url) && !findBookmarkByUrl(store, tab.url) ? tab.url : "";
  $("bm-edit-url").value = item ? item.url : suggest;
  if (!item && suggest) $("bm-edit-title").value = tab.title || "";
  const folder = item ? item.folder : (bmState.view !== "all" && bmState.view !== "favorites" ? bmState.view : BOOKMARK_ROOT);
  fillFolderSelect($("bm-edit-folder"), folder);
  $("bm-edit-fav").checked = item ? item.favorite : (favorite || bmState.view === "favorites");
  $("bm-edit-delete").hidden = !item;
  $("bm-edit-error").textContent = "";
  $("bm-editor").hidden = false;
  $("bookmarks-view").scrollTop = 0;
  const focus = item || !suggest ? $("bm-edit-url") : $("bm-edit-title");
  try { (item ? $("bm-edit-title") : focus).focus({ preventScroll: true }); } catch { focus.focus(); }
}

function closeBookmarkEditor() {
  bmState.editing = null;
  $("bm-editor").hidden = true;
}

function saveBookmarkEditor(event) {
  event.preventDefault();
  const fields = {
    title: $("bm-edit-title").value,
    url: $("bm-edit-url").value,
    folder: $("bm-edit-folder").value,
    favorite: $("bm-edit-fav").checked,
  };
  try {
    let store = bmLoad();
    if (bmState.editing && bmState.editing !== "new") {
      store = updateBookmarkEntry(store, bmState.editing, fields);
      bmCommit(store);
      bmStatus("Saved.");
    } else {
      const result = addBookmarkEntry(store, fields);
      store = result.store;
      if (!result.created) store = updateBookmarkEntry(store, result.item.id, { folder: fields.folder, favorite: fields.favorite });
      bmCommit(store);
      bmStatus(result.created ? `Added “${result.item.title}”.` : `That page was already saved, so it was updated.`);
    }
    closeBookmarkEditor();
    updateStar();
  } catch (error) {
    $("bm-edit-error").textContent = error instanceof Error ? error.message : "Could not save that bookmark";
  }
}

function bmImportText(text, name = "") {
  try {
    const label = `Imported ${new Date().toISOString().slice(0, 10)}`;
    const result = importBookmarkHtml(bmLoad(), text, { folderName: label });
    if (!result.added && !result.duplicates) {
      bmStatus("No bookmarks found in that file. Export an HTML bookmarks file from Brave (Bookmarks → Export bookmarks) and try again.", { error: true });
      return;
    }
    bmCommit(result.store);
    bmState.view = result.folder.id;
    renderBookmarksPage();
    const parts = [`Imported ${result.added} bookmark${result.added === 1 ? "" : "s"}${name ? ` from ${name}` : ""}`];
    if (result.duplicates) parts.push(`${result.duplicates} already saved`);
    if (result.skipped) parts.push(`${result.skipped} skipped (not http or https)`);
    bmStatus(`${parts.join(", ")}.`);
  } catch (error) {
    bmStatus(error instanceof Error ? error.message : "Could not read that file", { error: true });
  }
}

function bmExport() {
  const html = exportBookmarkHtml(bmLoad());
  if (desktopOn()) {
    desktopCommand(`bookmarks:export:${html}`);
    return;
  }
  const blob = new Blob([html], { type: "text/html" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `hog-bookmarks-${new Date().toISOString().slice(0, 10)}.html`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  bmStatus("Exported.");
}

function bmImport() {
  if (desktopOn()) {
    desktopCommand("bookmarks:import");
    return;
  }
  $("bm-file").click();
}

// Replies from hog's native file dialogs.
window.__hogBookmarks = (payload) => {
  if (!payload || typeof payload !== "object") return;
  if (payload.kind === "import") {
    if (payload.ok && typeof payload.text === "string") bmImportText(payload.text, payload.name || "");
    else if (payload.error) bmStatus(payload.error, { error: true });
  } else if (payload.kind === "export") {
    if (payload.ok) bmStatus(`Exported to ${payload.path}.`);
    else if (payload.error) bmStatus(payload.error, { error: true });
  }
};

// Keys hog's window catches while a web page has focus.
window.__hogKey = (name) => {
  if (name === "bookmark") toggleBookmark();
  else if (name === "bookmarks") showBookmarksView();
};

function renderBookmarks() {
  renderFavoriteStrip();
  renderFavGrid();
  renderBookmarksPage();
  if (typeof activeTab === "function" && activeTab()) updateStar();
}

function bindBookmarks() {
  $("bookmarks-btn").addEventListener("click", () => {
    if (bookmarksViewOpen()) renderTab();
    else showBookmarksView();
  });
  $("favs-all").addEventListener("click", () => showBookmarksView({ view: "all" }));
  $("favs-add").addEventListener("click", () => showBookmarksView({ add: true, favorite: true }));
  $("bookmark-row-done").addEventListener("click", hideBookmarkRow);
  $("bookmark-row-fav").addEventListener("click", () => {
    const item = bookmarkRowItem();
    if (!item) return hideBookmarkRow();
    bmCommit(toggleBookmarkFavorite(bmLoad(), item.id));
    const next = bookmarkRowItem();
    if (next) showBookmarkRow(next, $("bookmark-row-title").textContent);
  });
  $("bookmark-row-folder").addEventListener("change", (event) => {
    const item = bookmarkRowItem();
    if (!item) return hideBookmarkRow();
    bmCommit(updateBookmarkEntry(bmLoad(), item.id, { folder: event.target.value }));
  });
  $("bookmark-row-edit").addEventListener("click", () => {
    const item = bookmarkRowItem();
    hideBookmarkRow();
    if (item) showBookmarksView({ edit: item.id });
  });
  $("bookmark-row-remove").addEventListener("click", () => {
    const item = bookmarkRowItem();
    if (item) bmCommit(removeBookmarkEntry(bmLoad(), item.id));
    hideBookmarkRow();
    updateStar();
  });
  $("bookmark-row").addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideBookmarkRow();
  });
  const sides = [$("bm-views"), $("bm-folders")];
  for (const side of sides) {
    side.addEventListener("click", (event) => {
      const button = event.target.closest("[data-bm-view]");
      if (!button) return;
      bmState.view = button.dataset.bmView;
      closeBookmarkEditor();
      $("bm-rename-form").hidden = true;
      renderBookmarksPage();
    });
  }
  $("bm-views").querySelector('[data-bm-view="favorites"]').addEventListener("dragover", (event) => {
    if (!bmState.dragId) return;
    event.preventDefault();
    event.currentTarget.classList.add("is-drop");
  });
  $("bm-views").querySelector('[data-bm-view="favorites"]').addEventListener("dragleave", (event) => event.currentTarget.classList.remove("is-drop"));
  $("bm-views").querySelector('[data-bm-view="favorites"]').addEventListener("drop", (event) => {
    event.preventDefault();
    event.currentTarget.classList.remove("is-drop");
    const id = bmState.dragId;
    bmState.dragId = "";
    if (id) bmCommit(updateBookmarkEntry(bmLoad(), id, { favorite: true }));
  });
  $("bm-folder-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("bm-folder-name");
    try {
      const parent = bmState.view !== "all" && bmState.view !== "favorites" ? bmState.view : BOOKMARK_ROOT;
      const result = addBookmarkFolder(bmLoad(), input.value, parent);
      input.value = "";
      bmState.view = result.folder.id;
      bmCommit(result.store);
      bmStatus(`Made folder “${result.folder.name}”.`);
    } catch (error) {
      bmStatus(error instanceof Error ? error.message : "Could not make that folder", { error: true });
    }
  });
  $("bm-search").addEventListener("input", (event) => {
    bmState.query = event.target.value;
    renderBookmarksPage();
  });
  $("bm-search").addEventListener("keydown", (event) => {
    if (event.key === "Escape" && event.target.value) {
      event.target.value = "";
      bmState.query = "";
      renderBookmarksPage();
    }
  });
  $("bm-sort").addEventListener("change", (event) => {
    bmState.sort = event.target.value;
    renderBookmarksPage();
  });
  $("bm-add").addEventListener("click", () => openBookmarkEditor(null));
  $("bm-editor").addEventListener("submit", saveBookmarkEditor);
  $("bm-edit-cancel").addEventListener("click", closeBookmarkEditor);
  $("bm-edit-delete").addEventListener("click", () => {
    const id = bmState.editing;
    closeBookmarkEditor();
    if (id && id !== "new") deleteBookmarkWithUndo(id);
  });
  $("bm-editor").addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeBookmarkEditor();
  });
  $("bm-more").addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = $("bm-more-menu");
    menu.hidden = !menu.hidden;
    $("bm-more").setAttribute("aria-expanded", menu.hidden ? "false" : "true");
  });
  $("bm-more-menu").addEventListener("click", () => {
    $("bm-more-menu").hidden = true;
    $("bm-more").setAttribute("aria-expanded", "false");
  });
  $("bm-import").addEventListener("click", bmImport);
  $("bm-export").addEventListener("click", bmExport);
  $("bm-file").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 20_000_000) {
      bmStatus("That file is too large for a bookmarks file.", { error: true });
      return;
    }
    bmImportText(await file.text(), file.name);
  });
  $("bm-rename-folder").addEventListener("click", () => {
    const folder = bmLoad().folders.find((entry) => entry.id === bmState.view);
    if (!folder) return;
    $("bm-rename-input").value = folder.name;
    $("bm-rename-form").hidden = false;
    $("bm-rename-input").focus();
    $("bm-rename-input").select();
  });
  $("bm-rename-cancel").addEventListener("click", () => { $("bm-rename-form").hidden = true; });
  $("bm-rename-form").addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      bmCommit(renameBookmarkFolder(bmLoad(), bmState.view, $("bm-rename-input").value));
      $("bm-rename-form").hidden = true;
    } catch (error) {
      bmStatus(error instanceof Error ? error.message : "Could not rename that folder", { error: true });
    }
  });
  $("bm-delete-folder").addEventListener("click", () => {
    const store = bmLoad();
    const folder = store.folders.find((entry) => entry.id === bmState.view);
    if (!folder || folder.id === BOOKMARK_ROOT) return;
    bmUndo = store;
    const parent = folder.parent || BOOKMARK_ROOT;
    bmState.view = parent;
    bmCommit(removeBookmarkFolder(store, folder.id));
    bmStatus(`Deleted folder “${folder.name}”. Its bookmarks moved up a level.`, { undo: true });
  });
}

function historyItems() {
  return readList(HISTORY_KEY) || [];
}

function rememberHistory(title, url) {
  if (!url) return;
  const items = historyItems().filter((item) => item.url !== url);
  items.unshift({ title: title || hostOf(url), url, at: Date.now() });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, HISTORY_CAP)));
}

function renderHistory() {
  const list = $("history-list");
  list.replaceChildren();
  const items = historyItems();
  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = "No pages yet.";
    list.append(empty);
    return;
  }
  for (const item of items) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const title = document.createElement("span");
    title.textContent = item.title || hostOf(item.url);
    const small = document.createElement("small");
    small.textContent = item.url;
    button.title = item.url;
    button.append(title, small);
    button.addEventListener("click", () => {
      closePopovers();
      openUrl(item.url);
    });
    li.append(button);
    list.append(li);
  }
}

function hideSuggestions() {
  $("suggestions").hidden = true;
  $("suggestions").replaceChildren();
  addressInput.setAttribute("aria-expanded", "false");
  syncPageView();
}

function showSuggestions(query) {
  const box = $("suggestions");
  const needle = query.trim().toLowerCase();
  if (!needle) {
    hideSuggestions();
    return;
  }
  const pool = [
    ...bookmarks().map((item) => ({ ...item, kind: "Bookmark" })),
    ...historyItems().map((item) => ({ ...item, kind: "History" })),
  ];
  const seen = new Set();
  const hits = [];
  for (const item of pool) {
    if (!item.url || seen.has(item.url)) continue;
    const blob = `${item.title || ""} ${item.url}`.toLowerCase();
    if (!blob.includes(needle)) continue;
    seen.add(item.url);
    hits.push(item);
    if (hits.length >= 6) break;
  }
  box.replaceChildren();
  if (!hits.length) {
    hideSuggestions();
    return;
  }
  for (const hit of hits) {
    const button = document.createElement("button");
    button.type = "button";
    const title = document.createElement("span");
    title.textContent = hit.title || hostOf(hit.url);
    const small = document.createElement("small");
    small.textContent = `${hit.kind} · ${hit.url}`;
    button.title = hit.url;
    button.append(title, small);
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
      hideSuggestions();
      openUrl(hit.url);
    });
    box.append(button);
  }
  box.hidden = false;
  addressInput.setAttribute("aria-expanded", "true");
  syncPageView();
}

function closeSwapMenus() {
  document.querySelectorAll(".swap-token-menu.is-open").forEach((menu) => {
    menu.classList.remove("is-open");
    const button = menu.querySelector(".swap-token-btn");
    if (button) button.setAttribute("aria-expanded", "false");
  });
}

function closePopovers() {
  $("shields-panel").hidden = true;
  $("history-panel").hidden = true;
  $("shields").setAttribute("aria-expanded", "false");
  $("history-btn").setAttribute("aria-expanded", "false");
  const pageMenu = $("page-menu");
  if (pageMenu) pageMenu.hidden = true;
  const pageBtn = $("page-menu-btn");
  if (pageBtn) pageBtn.setAttribute("aria-expanded", "false");
  const menu = $("settings-menu");
  if (menu) menu.hidden = true;
  const settingsBtn = $("settings-btn");
  if (settingsBtn) settingsBtn.setAttribute("aria-expanded", "false");
  if (typeof closeKebabs === "function") closeKebabs();
  closeSwapMenus();
  setNetOpen(false);
  syncPageView();
}

function togglePopover(panelId, buttonId) {
  const panel = $(panelId);
  const willOpen = panel.hidden;
  closePopovers();
  panel.hidden = !willOpen;
  $(buttonId).setAttribute("aria-expanded", willOpen ? "true" : "false");
  if (panelId === "history-panel" && willOpen) renderHistory();
  syncPageView();
}

function directUrl(text) {
  try {
    const url = new URL(text);
    if (url.hostname === "html.duckduckgo.com") {
      const query = url.searchParams.get("q");
      return query ? `https://duckduckgo.com/?q=${encodeURIComponent(query)}` : DDG_HOME;
    }
  } catch {
    return text;
  }
  return text;
}

function looksLikeUrl(text) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return true;
  if (/\s/.test(text)) return false;
  return text.includes(".");
}

function openNative(tab, href, { push = true } = {}) {
  abortLoad(tab.id);
  tab.status = "";
  tab.loading = true;
  tab.url = href;
  tab.frameUrl = "";
  tab.title = hostOf(href);
  const entry = { url: href, title: tab.title, frameUrl: "", native: true };
  if (push) {
    tab.stack.splice(tab.index + 1);
    tab.stack.push(entry);
    tab.index = tab.stack.length - 1;
  } else if (tab.stack[tab.index]) {
    tab.stack[tab.index] = entry;
  } else {
    tab.stack.push(entry);
    tab.index = tab.stack.length - 1;
  }
  desktopCommand(`page:${tab.id}:${tab.isolated ? 1 : 0}:${href}`);
  renderTabs();
  if (tab.id === activeId) {
    addressInput.value = href;
    updateNav();
    renderTab();
  }
}

function setNodeSynced(synced) {
  const on = synced === true;
  document.querySelectorAll(".node-btn").forEach((button) => {
    button.classList.toggle("is-synced", on);
    button.setAttribute("aria-label", on ? "Warthog node, synced" : "Warthog node");
  });
  let changed = false;
  for (const tab of tabs) {
    if (tab.kind !== "node" || tab.synced === on) continue;
    tab.synced = on;
    changed = true;
  }
  if (changed) renderTabs();
  const current = activeTab();
  if (current?.kind === "node") renderShield(current);
}

function onPageMessage(msg) {
  if (!msg || typeof msg !== "object") return;
  if (msg.event === "popup" && msg.url) {
    createTab({ isolated: Boolean(msg.isolated) });
    openUrl(msg.url);
    return;
  }
  const tab = tabs.find((item) => String(item.id) === String(msg.id));
  if (!tab || tab.kind === "node") return;
  if (msg.event === "fail") {
    tab.loading = false;
    const failed = String(msg.url || "");
    const current = String(tab.url || "");
    // A frame or a custom-scheme probe is not the page the person opened.
    if (isNativeTab(tab) && /^https?:\/\//i.test(current) && failed && failed !== current) {
      if (tab.id === activeId) updateNav();
      return;
    }
    tab.status = msg.error || "Could not open that page";
    renderTabs();
    if (tab.id === activeId) renderTab();
    return;
  }
  if (msg.url) {
    tab.url = msg.url;
    const entry = tab.stack[tab.index];
    if (entry) entry.url = msg.url;
  }
  if (msg.title) {
    tab.title = String(msg.title).slice(0, 80);
    const entry = tab.stack[tab.index];
    if (entry) entry.title = tab.title;
  }
  if (typeof msg.back === "boolean") tab.canBack = msg.back;
  if (typeof msg.forward === "boolean") tab.canForward = msg.forward;
  if (typeof msg.loading === "boolean") tab.loading = msg.loading;
  if (msg.event === "commit" || msg.event === "finish") {
    tab.status = "";
    if (msg.event === "finish" && tab.url) {
      sessionStorage.setItem(LAST_URL, tab.url);
      rememberHistory(tab.title, tab.url);
    }
  }
  renderTabs();
  if (tab.id !== activeId) return;
  // A page finishing in the background must not close hog://bookmarks or hog://files.
  if (bookmarksViewOpen() || filesViewOpen() || hogsViewOpen()) {
    updateNav();
    updateStar();
    return;
  }
  renderTab();
}

async function openUrl(raw, { push = true, method, fields } = {}) {
  let tab = activeTab();
  if (!tab) return;
  if (tab.kind === "shell") {
    createTab();
    return openUrl(raw, { push, method, fields });
  }
  let text = String(raw || "").trim();
  if (/^hog:\/\/bookmarks\/?$/i.test(text)) {
    showBookmarksView();
    return;
  }
  if (/^hog:\/\/hogs\/?$/i.test(text)) {
    showHogsView();
    return;
  }
  if (/^hog:\/\/files(\/.*)?$/i.test(text)) {
    let path = text.replace(/^hog:\/\/files\/?/i, "");
    try {
      path = decodeURIComponent(path);
    } catch {
      path = "";
    }
    showFilesView(path ? { root: "shares", path: path.replace(/\/+$/, "") } : {});
    return;
  }
  if (/^hog:\/\/settings\/?/i.test(text)) {
    showSettingsPage(text.replace(/^hog:\/\/settings\/?/i, "") || "general");
    return;
  }
  text = directUrl(text);
  if (!text) {
    goHome();
    return;
  }
  markHomeIntro();
  hideSuggestions();
  if (/^hog-post:/i.test(text)) {
    tab.status = "This browser opens links. It does not submit forms.";
    tab.frameUrl = "";
    renderTab();
    return;
  }
  const target = looksLikeUrl(text)
    ? text
    : `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
  if (isNodeUrl(target) && tab.kind !== "node") {
    const node = tabs.find((item) => item.kind === "node");
    if (node?.frameUrl) {
      selectTab(node.id);
      return;
    }
    if (!node) createTab({ kind: "node" });
    else if (node.id !== activeId) selectTab(node.id);
    return openUrl(target, { push, method, fields });
  }
  tab = activeTab();
  const posting = String(method || "GET").toUpperCase() === "POST";
  if (isNativeTab(tab) && !posting) {
    const resolved = resolveAddress(target);
    if (resolved.error) {
      tab.status = resolved.error;
      tab.frameUrl = "";
      tab.url = target;
      renderTab();
      return;
    }
    openNative(tab, resolved.href, { push });
    return;
  }
  abortLoad(tab.id);
  const gen = bump(tab.id);
  const controller = new AbortController();
  loads.set(tab.id, controller);
  const tabId = tab.id;
  tab.status = "Loading…";
  tab.url = target;
  addressInput.value = tabId === activeId ? target : addressInput.value;
  renderTabs();
  if (tabId === activeId) {
    updateNav();
    showStatus("Loading…");
  }
  try {
    const payload = { url: target };
    if (posting) {
      payload.method = "POST";
      payload.fields = (Array.isArray(fields) ? fields : []).slice(0, 40).map((field) => ({
        name: String(field?.name ?? "").slice(0, 200),
        value: String(field?.value ?? "").slice(0, 4000),
      }));
    }
    const response = await fetch("/api/browse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await response.json();
    const owner = tabs.find((item) => item.id === tabId);
    if (!owner || navGen.get(tabId) !== gen) return;
    if (!response.ok || !data.ok) {
      owner.status = data.error || "Could not open that page";
      owner.frameUrl = "";
      if (tabId === activeId) renderTab();
      else renderTabs();
      return;
    }
    owner.status = "";
    owner.frameUrl = data.frameUrl || "";
    owner.url = data.finalUrl;
    owner.title = (data.title || hostOf(data.finalUrl) || "Page").slice(0, 80);
    sessionStorage.setItem(LAST_URL, data.finalUrl);
    rememberHistory(owner.title, data.finalUrl);
    const entry = {
      url: data.finalUrl,
      title: owner.title,
      frameUrl: data.frameUrl || "",
      method: posting ? "POST" : "",
      fields: posting ? payload.fields : null,
    };
    owner.method = entry.method;
    owner.fields = entry.fields;
    if (push) {
      owner.stack.splice(owner.index + 1);
      owner.stack.push(entry);
      owner.index = owner.stack.length - 1;
    } else if (owner.stack[owner.index]) {
      owner.stack[owner.index] = entry;
    } else {
      owner.stack.push(entry);
      owner.index = owner.stack.length - 1;
    }
    renderTabs();
    if (tabId === activeId) renderTab();
  } catch (error) {
    if (error.name === "AbortError") {
      const owner = tabs.find((item) => item.id === tabId);
      if (!owner || navGen.get(tabId) !== gen) return;
      const previous = owner.stack[owner.index];
      if (previous) applyOwned(owner, previous);
      else {
        owner.status = "";
        owner.url = "";
        owner.frameUrl = "";
        owner.title = "New tab";
      }
      renderTabs();
      if (tabId === activeId) renderTab();
      return;
    }
    const owner = tabs.find((item) => item.id === tabId);
    if (!owner || navGen.get(tabId) !== gen) return;
    owner.status = error.message || "Could not open that page";
    owner.frameUrl = "";
    if (tabId === activeId) renderTab();
  } finally {
    if (loads.get(tabId) === controller) loads.delete(tabId);
    if (tabId === activeId) updateNav();
  }
}

function applyOwned(tab, entry) {
  tab.url = entry.url || "";
  tab.title = entry.title || (entry.url ? hostOf(entry.url) : "New tab");
  tab.frameUrl = entry.frameUrl || "";
  tab.status = "";
  tab.method = entry.method || "";
  tab.fields = entry.fields || null;
}

function shortAddress(address) {
  if (!address || address.length < 12) return address || "Not unlocked";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function shortEvm(address) {
  if (!address || address.length < 10) return address || "";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function startSession(account) {
  session = publicAccount(account);
  scheduleLock();
}

function savedAccountIndex() {
  const n = Number(localStorage.getItem(ACCOUNT_INDEX_KEY) || "0");
  return Number.isInteger(n) && n >= 0 && n <= 50 ? n : 0;
}

function readAccountBook() {
  try {
    const raw = JSON.parse(localStorage.getItem(ACCOUNT_BOOK_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((row) => row && typeof row.address === "string").slice(0, 51);
  } catch {
    return [];
  }
}

function writeAccountBook(book) {
  localStorage.setItem(ACCOUNT_BOOK_KEY, JSON.stringify(book.slice(0, 51)));
}

function resetAccountBook(account) {
  const name = localStorage.getItem(NAME_KEY) || "Account 1";
  writeAccountBook([{ name, address: account.address }]);
  localStorage.setItem(ACCOUNT_INDEX_KEY, "0");
}

function clearAccountBook() {
  localStorage.removeItem(ACCOUNT_BOOK_KEY);
  localStorage.removeItem(ACCOUNT_INDEX_KEY);
}

function renderAccounts() {
  const list = $("account-list");
  const note = $("account-limit");
  const add = $("account-add");
  if (!list || !note || !add) return;
  list.replaceChildren();
  const phrase = Boolean(session && session.hasPhrase);
  if (!phrase) {
    note.textContent = "This wallet is one private key. Create or restore a recovery phrase to add Warthog accounts the way the extension does.";
    add.hidden = true;
    return;
  }
  const book = readAccountBook();
  add.hidden = false;
  add.disabled = book.length >= 51;
  note.textContent = "Each account is the next Warthog address from this phrase. Ethereum, Bitcoin, Hemi, and Solana stay on the first address.";
  const current = savedAccountIndex();
  book.forEach((row, index) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = `${row.name || `Account ${index + 1}`} · ${shortAddress(row.address)}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tiny";
    button.dataset.accountIndex = String(index);
    button.textContent = index === current ? "In use" : "Use";
    button.disabled = index === current;
    item.append(name, button);
    list.append(item);
  });
}

async function usePhraseAccount(index) {
  if (!session || !session.hasPhrase) return;
  const book = readAccountBook();
  if (!book[index]) return;
  const next = await vaultCall("activate", { index });
  if (next.address !== book[index].address) throw new Error("That account does not match this phrase.");
  localStorage.setItem(ACCOUNT_INDEX_KEY, String(index));
  const name = book[index].name || `Account ${index + 1}`;
  localStorage.setItem(NAME_KEY, name);
  $("w-title").textContent = name;
  $("account-label").textContent = name;
  startSession(next);
  await refreshWallet();
  renderAccounts();
}

function paintNetMenu() {
  const chain = selectedChain();
  const menuChain = isWartChain(chain) ? "wart" : chain;
  const option = document.querySelector(`#net-list [data-chain="${menuChain}"]`);
  $("net-face").dataset.mark = option?.dataset.mark || "wart";
  $("net-ticker").textContent = option?.dataset.ticker || "WART";
  document.querySelectorAll("#net-list [data-chain]").forEach((node) => {
    const on = node.dataset.chain === menuChain;
    node.classList.toggle("is-on", on);
    node.setAttribute("aria-selected", on ? "true" : "false");
  });
}

function paintWartBadge() {
  const badge = $("wart-net");
  const chain = selectedChain();
  const wart = isWartChain(chain);
  badge.hidden = !wart;
  if (!wart) return;
  const mainnet = chain === "mainnet";
  badge.textContent = mainnet ? "Mainnet" : "Testnet";
  badge.classList.toggle("is-main", mainnet);
  badge.title = mainnet ? "Switch to the DeFi testnet" : "Switch to mainnet";
  badge.setAttribute("aria-label", `${badge.textContent}. Switch network`);
}

function setNetOpen(open) {
  if (open) closeSwapMenus();
  $("net-panel").hidden = !open;
  $("net-btn").setAttribute("aria-expanded", open ? "true" : "false");
  $("net-menu").classList.toggle("is-open", open);
}

function paintChain() {
  const chain = selectedChain();
  const spec = CHAIN_VIEW[chain];
  const address = activeAddress();
  paintNetMenu();
  paintWartBadge();
  if (!session) {
    $("w-addr-short").textContent = "Not unlocked";
    $("evm-line").textContent = "";
  } else {
    $("w-addr-short").textContent = address ? shortAddress(address) : "No account";
    drawIdenticon(address || session.address);
    if (chain === "ethereum" && session.evmAddress) $("evm-line").textContent = `Sites see ${shortEvm(session.evmAddress)}`;
    else if (chain === "hemi" && session.evmAddress) $("evm-line").textContent = "Same address as Ethereum. Gas is ETH on Hemi.";
    else if ((chain === "ethereum" || chain === "hemi") && !session.evmAddress) $("evm-line").textContent = "Restore a 12 or 24 word phrase to open Ethereum and Hemi.";
    else if (chain === "bitcoin" && !address) $("evm-line").textContent = "Restore a 12 or 24 word phrase to open Bitcoin.";
    else if (chain === "solana" && !address) $("evm-line").textContent = "Restore a 12 or 24 word phrase to open Solana.";
    else if (chain === "solana") $("evm-line").textContent = "SOL on this address. Other tokens show here once they have a balance.";
    else $("evm-line").textContent = "";
  }
  if (session) $("address-line").textContent = session.address;
  $("receive-address").textContent = address || (session ? "No address on this network." : "Not unlocked");
  const missingName = chain === "bitcoin" ? "Bitcoin" : chain === "solana" ? "Solana" : chain === "hemi" ? "Hemi" : "Ethereum";
  $("receive-note").textContent = address
    ? `Send ${spec.symbol} to this address on ${spec.label}.`
    : session && (chain === "ethereum" || chain === "hemi" || chain === "bitcoin" || chain === "solana")
      ? `Restore a 12 or 24 word phrase to open a ${missingName} account.`
      : "";
  const spend = Boolean(address) && (isWartChain(chain) || chain === "ethereum" || chain === "hemi" || chain === "bitcoin" || chain === "solana");
  $("send-to-label").hidden = !spend;
  $("send-amount-label").hidden = !spend;
  $("send-fee-label").hidden = !isWartChain(chain);
  $("send-button").hidden = !spend;
  $("send-to").placeholder = isWartChain(chain)
    ? "48 hex characters"
    : chain === "bitcoin"
      ? "bc1 address"
      : chain === "solana"
        ? "Solana address"
        : "0x address";
  const missingAccount = session && !address && (chain === "ethereum" || chain === "hemi" || chain === "bitcoin" || chain === "solana");
  $("send-chain-note").hidden = !missingAccount && chain !== "bitcoin" && chain !== "solana";
  if (missingAccount) {
    const name = chain === "bitcoin" ? "Bitcoin" : chain === "solana" ? "Solana" : chain === "hemi" ? "Hemi" : "Ethereum";
    $("send-chain-note").textContent = `This key has no ${name} account. Restore a 12 or 24 word phrase to open one.`;
  } else if (chain === "bitcoin") {
    $("send-chain-note").textContent = "The miner fee comes out of the Bitcoin balance. Max leaves that fee and the dust limit. Coins that are still confirming stay out of Max.";
  } else if (chain === "solana") {
    $("send-chain-note").textContent = "Max leaves the network fee and the rent-exempt minimum in the account.";
  } else {
    $("send-chain-note").textContent = "";
  }
  if ($("phrase-note") && session) {
    $("phrase-note").textContent = session.hasPhrase
      ? "These 12 or 24 words back up every Warthog account from this phrase, plus Ethereum, Bitcoin, Hemi, and Solana. Enter the password to show them."
      : "This wallet is one private key. It spends Warthog only. Ethereum, Hemi, Bitcoin, and Solana need a recovery phrase.";
  }
  const reveal = $("phrase-reveal-form");
  if (reveal) reveal.hidden = !(session && session.hasPhrase);
}

function drawIdenticon(address) {
  const canvas = $("identicon");
  const ctx = canvas.getContext("2d");
  const cells = 5;
  const scale = canvas.width / cells;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!address) {
    ctx.fillStyle = "#27272a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }
  let hash = 0;
  for (let i = 0; i < address.length; i++) hash = (hash * 33 + address.charCodeAt(i)) >>> 0;
  const hue = hash % 360;
  ctx.fillStyle = `hsl(${hue} 42% 16%)`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = `hsl(${hue} 72% 58%)`;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < 3; x++) {
      hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
      if ((hash & 1) === 0) continue;
      ctx.fillRect(x * scale, y * scale, scale, scale);
      const mirror = cells - 1 - x;
      if (mirror !== x) ctx.fillRect(mirror * scale, y * scale, scale, scale);
    }
  }
}

function edgeFace(which, open) {
  const tab = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  tab.querySelector(".edge-chevron").textContent = which === "wallet" ? (open ? "›" : "‹") : (open ? "‹" : "›");
  tab.classList.toggle("is-open", open);
}

const PILL_W = 112;
const SPOT_TOP_KEY = { tabs: "hog-tabs-spot-top", wallet: "hog-wallet-spot-top" };
let pillLive = "";

function nativePageUp() {
  const tab = activeTab();
  return Boolean(tab && isNativeTab(tab) && tab.url && !tab.status && pageSurfaceClear());
}

function pillBox(which) {
  const el = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  const rect = el.getBoundingClientRect();
  const y = Math.round(rect.top);
  const h = Math.max(1, Math.round(rect.height));
  if (which === "tabs") {
    const stage = $("stage").getBoundingClientRect();
    return { x: Math.round(stage.left + 2), y, w: PILL_W, h };
  }
  const stage = $("stage").getBoundingClientRect();
  return { x: Math.round(stage.right - 2 - PILL_W), y, w: PILL_W, h };
}

function spotParent(el) {
  return el.offsetParent || $("stage");
}

function clampSpotTop(el, top) {
  const parent = spotParent(el);
  const height = el.getBoundingClientRect().height || 46;
  const limit = Math.max(8, parent.clientHeight - height - 8);
  return Math.min(limit, Math.max(8, Math.round(top)));
}

function applySpotTop(which, top, publish = true) {
  const el = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  const next = clampSpotTop(el, top);
  el.style.top = next + "px";
  localStorage.setItem(SPOT_TOP_KEY[which], String(next));
  if (publish) publishEdges();
  return next;
}

function restoreSpotTops() {
  localStorage.removeItem("hog-tabs-spot-h");
  localStorage.removeItem("hog-wallet-spot-h");
  for (const which of ["tabs", "wallet"]) {
    const raw = localStorage.getItem(SPOT_TOP_KEY[which]);
    if (raw == null || raw === "") continue;
    const saved = Number(raw);
    if (Number.isFinite(saved) && saved >= 0) applySpotTop(which, saved);
  }
}

function bindSpotDrag(which) {
  const el = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  let originY = 0;
  let originTop = 0;
  let active = false;
  let moved = false;
  el.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    active = true;
    moved = false;
    originY = event.clientY;
    originTop = el.offsetTop;
    try { el.setPointerCapture(event.pointerId); } catch { /* synthetic press */ }
  });
  el.addEventListener("pointermove", (event) => {
    if (!active) return;
    const dy = event.clientY - originY;
    if (Math.abs(dy) < 4) return;
    moved = true;
    el.classList.add("is-dragging");
    el.classList.remove("is-hot");
    hideEdgePill();
    applySpotTop(which, originTop + dy);
  });
  const stop = () => {
    if (!active) return;
    active = false;
    el.classList.remove("is-dragging");
    if (moved) el.dataset.dragged = "1";
  };
  el.addEventListener("pointerup", stop);
  el.addEventListener("pointercancel", stop);
  el.addEventListener("click", (event) => {
    if (el.dataset.dragged !== "1") return;
    event.preventDefault();
    event.stopPropagation();
    delete el.dataset.dragged;
  }, true);
}

function pillFace(which) {
  if (which === "tabs") {
    return $("stage").classList.contains("is-tabs-closed") ? "Tabs ›" : "‹ Tabs";
  }
  return wallet.classList.contains("is-hidden") ? "‹ Wallet" : "Wallet ›";
}

function pillHitsPage(box) {
  if (!nativePageUp()) return false;
  const page = $("view").getBoundingClientRect();
  return box.x < page.right - 1 && box.x + box.w > page.left + 1 && box.y < page.bottom - 1 && box.y + box.h > page.top + 1;
}

function hideEdgePill() {
  if (!pillLive) return;
  pillLive = "";
  const command = "pill:hide";
  window.__hogLastPill = command;
  desktopCommand(command);
}

function showEdgePill(which) {
  const box = pillBox(which);
  if (!desktopOn() || !pillHitsPage(box)) {
    hideEdgePill();
    return;
  }
  const command = `pill:${box.x}:${box.y}:${box.w}:${box.h}:${which}:${pillFace(which)}`;
  if (command === pillLive) return;
  pillLive = command;
  window.__hogLastPill = command;
  desktopCommand(command);
}

function heatEdge(which, on, event) {
  const el = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  if (el.classList.contains("is-dragging")) return;
  el.classList.toggle("is-hot", on);
  if (on) {
    showEdgePill(which);
    return;
  }
  if (event && pillLive) {
    const box = pillBox(which);
    if (event.clientX >= box.x && event.clientX < box.x + box.w && event.clientY >= box.y && event.clientY < box.y + box.h) return;
  }
  hideEdgePill();
}

let pillHold = false;
let spotHold = "";
let spotLeave = 0;
window.__hogPillHold = () => {
  pillHold = true;
};
window.__hogPillHide = () => {
  pillHold = false;
  hideEdgePill();
  $("tabs-edge").classList.remove("is-hot");
  $("wallet-edge").classList.remove("is-hot");
};
window.__hogSpotIn = (which) => {
  spotLeave += 1;
  spotHold = which;
  heatEdge(which, true);
};
window.__hogSpotOut = (which) => {
  const token = ++spotLeave;
  if (spotHold === which) spotHold = "";
  setTimeout(() => {
    if (token !== spotLeave || pillHold) return;
    heatEdge(which, false);
  }, 50);
};
window.__hogSpotDown = (which) => {
  spotLeave += 1;
  const el = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  el.classList.add("is-dragging");
  el.classList.remove("is-hot");
  hideEdgePill();
};
window.__hogSpotSlide = (which, viewportTop) => {
  const el = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  const parentTop = spotParent(el).getBoundingClientRect().top;
  applySpotTop(which, viewportTop - parentTop, false);
};
window.__hogSpotUp = (which, moved) => {
  const el = $(which === "wallet" ? "wallet-edge" : "tabs-edge");
  el.classList.remove("is-dragging");
  if (moved) publishEdges();
  else el.click();
};
window.__hogEdgeMove = (which, top) => {
  if (which !== "tabs" && which !== "wallet") return;
  applySpotTop(which, Number(top), false);
};
window.__hogEdgeEnd = (which) => {
  if (which !== "tabs" && which !== "wallet") return;
  publishEdges();
};
window.__hogEdgeClick = (which) => {
  const el = document.getElementById(which === "wallet" ? "wallet-edge" : "tabs-edge");
  if (el) el.click();
};
window.__hogLastPill = "";
let lastEdges = "";

function publishEdges() {
  if (!desktopOn()) return;
  const page = nativePageUp();
  const stageEl = $("stage");
  const stage = stageEl.getBoundingClientRect();
  const metrics = getComputedStyle(stageEl);
  const lineW = parseFloat(metrics.getPropertyValue("--edge")) || 2;
  const spotW = parseFloat(metrics.getPropertyValue("--nub")) || 16;
  const pack = (show, rect) => show
    ? [Math.round(rect.left), Math.round(rect.top), Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height))].join(":")
    : "0:0:0:0";
  const spot = (which) => {
    const rect = $(which === "wallet" ? "wallet-edge" : "tabs-edge").getBoundingClientRect();
    const left = which === "wallet" ? stage.right - spotW : stage.left;
    return { left, top: rect.top, width: spotW, height: rect.height };
  };
  const tabsClosed = stageEl.classList.contains("is-tabs-closed");
  const walletClosed = wallet.classList.contains("is-hidden");
  const command = [
    "edges",
    pack(page && tabsClosed, { left: stage.left, top: stage.top, width: lineW, height: stage.height }),
    pack(page && walletClosed, { left: stage.right - lineW, top: stage.top, width: lineW, height: stage.height }),
    pack(page && tabsClosed, spot("tabs")),
    pack(page && walletClosed, spot("wallet")),
  ].join(":");
  if (command === lastEdges) return;
  lastEdges = command;
  window.__hogLastEdges = command;
  desktopCommand(command);
}

function setWalletOpen(open) {
  wallet.classList.toggle("is-hidden", !open);
  if (open) wallet.removeAttribute("inert");
  else wallet.setAttribute("inert", "");
  const tab = $("wallet-edge");
  tab.hidden = false;
  tab.classList.remove("is-hot");
  edgeFace("wallet", open);
  $("wallet-edge-label").textContent = "AI";
  tab.setAttribute("aria-expanded", open ? "true" : "false");
  tab.setAttribute("aria-label", open ? "Hide AI" : "AI");
  if (open) desktopCommand("containers:ai-models");
  if (!open && wallet.contains(document.activeElement)) tab.focus();
  localStorage.setItem(WALLET_OPEN_KEY, open ? "1" : "0");
  hideEdgePill();
  trackView();
  if (!open) stopCelebrate();
}

function setTabsOpen(open) {
  const stage = $("stage");
  stage.classList.toggle("is-tabs-closed", !open);
  const tab = $("tabs-edge");
  tab.classList.remove("is-hot");
  edgeFace("tabs", open);
  $("tabs-edge-label").textContent = "Tabs";
  tab.setAttribute("aria-expanded", open ? "true" : "false");
  tab.setAttribute("aria-label", open ? "Hide tabs" : "Tabs");
  localStorage.setItem(TABS_OPEN_KEY, open ? "1" : "0");
  hideEdgePill();
  trackView();
}

function navFor(page) {
  if (TRADE_PAGES.has(page)) return "trade";
  if (page === "activity" || page === "activity-detail") return "activity";
  if (SETTINGS_PAGES.has(page)) return "settings";
  return "home";
}

function showWalletPage(name) {
  stopCelebrate();
  const page = WALLET_PAGES.includes(name) ? name : "home";
  for (const id of WALLET_PAGES) $(`wpage-${id}`).hidden = id !== page;
  const stage = $("stage");
  if (stage) stage.classList.toggle("is-trade-sheet", TRADE_PAGES.has(page));
  if (page === "home") paintHomeActivity();
  const nav = navFor(page);
  document.querySelectorAll("#w-nav [data-wpage]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.wpage === nav);
  });
  if (page === "display") renderDisplayPicks();
  if (page === "autolock") $("autolock").value = String(lockMinutes());
  if (page === "account") $("account-name").value = localStorage.getItem(NAME_KEY) || "";
  if (page === "accounts") renderAccounts();
  if (page === "sites") renderSites();
  if (page === "account") paintPasskey();
  if (page === "aave") void loadAavePage();
  if (page === "safetrade") void paintSafePage();
  if (page === "swap") paintSwapPage();
  if (page === "activity") paintActivity();
  if (page === "activity-detail") paintActivityDetail();
  if (page !== "phrase" && $("revealed-phrase")) {
    $("revealed-phrase").value = "";
    $("revealed-phrase").hidden = true;
  }
  syncNetworkActions();
}

const shells = new Map();

function showShell(tab) {
  hideSuggestions();
  closePopovers();
  viewSeq += 1;
  hideBrowserSettings();
  home.hidden = true;
  paintWorldButton();
  status.hidden = true;
  frame.hidden = true;
  view.classList.remove("is-page");
  frame.removeAttribute("srcdoc");
  if (frame.getAttribute("src")) frame.src = "about:blank";
  parkNode();
  const panel = $("shell-view");
  panel.hidden = false;
  for (const child of panel.children) child.hidden = child.dataset.tab !== String(tab.id);
  addressInput.value = tab.tip || tab.title || "";
  document.title = tab.title ? `${tab.title} — Hog` : "Hog";
  reportView(false);
  const session = shells.get(tab.id);
  if (session) {
    requestAnimationFrame(() => {
      session.fit.fit();
      session.term.focus();
    });
  }
}

function closeShell(id) {
  const session = shells.get(id);
  if (!session) return;
  shells.delete(id);
  if (session.ws) session.ws.close();
  session.term.dispose();
  document.querySelector(`#shell-view [data-tab="${id}"]`)?.remove();
  if (session.token) desktopCommand(`containers:shell-close:${session.token}`);
}

function beginShell(name) {
  const tab = createTab({ kind: "shell", title: `ssh ${name}` });
  tab.tip = `ssh hog@${name}`;
  tab.shellName = name;
  const pane = document.createElement("div");
  pane.className = "shell-pane";
  pane.dataset.tab = String(tab.id);
  const bar = document.createElement("div");
  bar.className = "shell-bar";
  const note = document.createElement("p");
  note.className = "note";
  note.textContent = `hog can sudo apt-get, or sudo dnf on Fedora. Save image stores ${name}:local.`;
  const save = document.createElement("button");
  save.type = "button";
  save.className = "tiny";
  save.textContent = "Save image";
  save.addEventListener("click", () => {
    save.disabled = true;
    note.textContent = `Saving ${name}:local…`;
    desktopCommand(`containers:commit:${name}`);
  });
  const host = document.createElement("div");
  host.className = "shell-term";
  bar.append(note, save);
  pane.append(bar, host);
  $("shell-view").append(pane);
  const term = new Terminal({
    cursorBlink: true,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: 14,
    scrollback: 2000,
    theme: {
      background: "#101012",
      foreground: "#f4f4f5",
      cursor: "#fdb913",
      selectionBackground: "#fdb91355",
    },
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.open(host);
  term.writeln(`Installing SSH in ${name}.`);
  term.writeln("The first time can take a few minutes.");
  term.writeln("You are hog. Update with: sudo apt-get update");
  shells.set(tab.id, { term, fit, ws: null, token: "", name, note, save });
  renderTabs();
  showShell(tab);
  desktopCommand(`containers:shell:${name}`);
}

function connectShell(shell) {
  const tab = [...tabs].reverse().find((item) => item.kind === "shell" && item.shellName === shell.name && !shells.get(item.id)?.ws);
  const session = tab && shells.get(tab.id);
  if (!session) return;
  if (!shell.token || !shell.port) {
    session.term.writeln(`\r\n${shell.error || "Could not open SSH."}`);
    return;
  }
  session.token = shell.token;
  const ws = new WebSocket(`ws://127.0.0.1:${shell.port}/ssh?token=${encodeURIComponent(shell.token)}`);
  ws.binaryType = "arraybuffer";
  session.ws = ws;
  let noted = false;
  const note = (text) => {
    if (noted) return;
    noted = true;
    session.term.writeln(`\r\n${text}`);
  };
  ws.addEventListener("open", () => {
    session.fit.fit();
    ws.send(JSON.stringify({ type: "resize", cols: session.term.cols, rows: session.term.rows }));
    session.term.focus();
  });
  ws.addEventListener("message", (event) => {
    if (typeof event.data === "string") session.term.write(event.data);
    else session.term.write(new Uint8Array(event.data));
  });
  ws.addEventListener("close", () => note("Session closed."));
  ws.addEventListener("error", () => note("Could not open the SSH session."));
  session.term.onData((data) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(new TextEncoder().encode(data));
  });
  session.term.onResize(({ cols, rows }) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "resize", cols, rows }));
  });
}

const SSH_CAPS = ["SETUID", "SETGID", "CHOWN", "DAC_OVERRIDE", "FOWNER", "NET_BIND_SERVICE", "SYS_CHROOT", "AUDIT_WRITE", "KILL"];

function publishSpec(port) {
  const body = `${port.host}:${port.dest}/${port.proto}`;
  return port.bind ? `${port.bind}:${body}` : body;
}

function composeCommand(spec) {
  const parts = ["docker", "run", "-d", "--name", spec.name, "--cap-drop=ALL"];
  for (const cap of SSH_CAPS) parts.push(`--cap-add=${cap}`);
  if (spec.vpn) parts.push("--cap-add=NET_ADMIN", "--device", "/dev/net/tun");
  parts.push("--pids-limit", "1024", "--memory", "2g", "--memory-swap", "2g");
  if (spec.network) parts.push("--network", spec.network);
  if (spec.network !== "host") {
    for (const port of spec.ports) parts.push("-p", publishSpec(port));
    for (const item of spec.sysctls || []) parts.push("--sysctl", item);
  }
  for (const item of spec.env || []) parts.push("-e", item);
  parts.push(spec.image);
  if (spec.command && spec.command.length) parts.push(...spec.command);
  else if (!imageBringsCommand(spec.image)) parts.push("sleep", "infinity");
  return parts.join(" ");
}

function imageBringsCommand(image) {
  const text = String(image || "").toLowerCase();
  return text.includes("wireguard") || text.includes("tailscale") || text.includes("cartesi") || text.includes("jellyfin") || text.includes("ollama") || text.includes("open-webui");
}

function allowedLaunchNetwork(name, image, network) {
  if (!network) return true;
  const img = String(image || "").toLowerCase();
  if (network === "hog-tailscale" || network === "host") {
    return name === "tailscale" && img.includes("tailscale");
  }
  if (network === "hog-ai") {
    return (name === "hog-ollama" && img.startsWith("ollama/ollama"))
      || (name === "hog-open-webui" && img.includes("open-webui/open-webui"));
  }
  return false;
}

function readPort(text) {
  const match = /^(?:(?<bind>(?:\d{1,3}\.){3}\d{1,3}):)?(?<host>\d{1,5}):(?<dest>\d{1,5})(?:\/(?<proto>tcp|udp))?$/.exec(text || "");
  if (!match) return null;
  const num = (value) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1 || number > 65535) return "";
    return String(number);
  };
  const host = num(match.groups.host);
  const dest = num(match.groups.dest);
  if (!host || !dest) return null;
  let bind = "";
  if (match.groups.bind) {
    const parts = match.groups.bind.split(".");
    if (parts.some((part) => Number(part) > 255)) return null;
    bind = parts.map((part) => String(Number(part))).join(".");
  }
  return { bind, host, dest, proto: match.groups.proto || "tcp" };
}

function readLaunch(text) {
  const raw = String(text || "").trim();
  if (!raw || /['"`$\\;&|<>]/.test(raw)) return null;
  const tokens = raw.split(/\s+/);
  if (tokens.length < 4 || tokens[0] !== "docker" || tokens[1] !== "run") return null;
  let name = "";
  const ports = [];
  const env = [];
  const sysctls = [];
  let vpn = false;
  let tun = false;
  let network = "";
  const positional = [];
  let index = 2;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === "-d" || token === "--detach") {
      index += 1;
      continue;
    }
    if (token === "--cap-drop=ALL" || token === "--cap-drop=CAP_ALL") {
      index += 1;
      continue;
    }
    if (token === "--cap-drop") {
      const value = (tokens[index + 1] || "").toUpperCase();
      if (value !== "ALL" && value !== "CAP_ALL") return null;
      index += 2;
      continue;
    }
    if (token === "--cap-add" || token.startsWith("--cap-add=")) {
      const cap = (token === "--cap-add" ? tokens[index + 1] : token.slice("--cap-add=".length) || "")
        .toUpperCase()
        .replace(/^CAP_/, "");
      if (!cap) return null;
      if (cap === "NET_ADMIN") vpn = true;
      else if (!SSH_CAPS.includes(cap)) return null;
      index += token === "--cap-add" ? 2 : 1;
      continue;
    }
    if (token === "--device" || token.startsWith("--device=")) {
      const device = token === "--device" ? tokens[index + 1] : token.slice("--device=".length);
      if (device !== "/dev/net/tun") return null;
      tun = true;
      index += token === "--device" ? 2 : 1;
      continue;
    }
    if (token === "-p" || token === "--publish" || token.startsWith("--publish=") || (token.startsWith("-p") && token !== "-p")) {
      const spec = token === "-p" || token === "--publish"
        ? tokens[index + 1]
        : token.replace(/^(?:--publish=|-p)/, "");
      const port = readPort(spec);
      if (!port) return null;
      ports.push(port);
      index += token === "-p" || token === "--publish" ? 2 : 1;
      continue;
    }
    if (positional.length) {
      positional.push(token);
      index += 1;
      continue;
    }
    if (token === "--name") {
      name = tokens[index + 1] || "";
      index += 2;
      continue;
    }
    if (token.startsWith("--name=")) {
      name = token.slice("--name=".length);
      index += 1;
      continue;
    }
    if (token === "--pids-limit" || token === "--memory" || token === "--memory-swap") {
      if (!tokens[index + 1]) return null;
      index += 2;
      continue;
    }
    if (/^--(?:pids-limit|memory|memory-swap)=/.test(token)) {
      index += 1;
      continue;
    }
    if (token === "-e" || token === "--env" || token.startsWith("--env=")) {
      const value = token === "-e" || token === "--env" ? tokens[index + 1] : token.slice("--env=".length);
      if (!/^[A-Z][A-Z0-9_]{0,79}=[A-Za-z0-9_.:/+@,-]{1,80}$/.test(value || "")) return null;
      env.push(value);
      index += token.startsWith("--env=") ? 1 : 2;
      continue;
    }
    if (token === "--sysctl" || token.startsWith("--sysctl=")) {
      const value = token === "--sysctl" ? tokens[index + 1] : token.slice("--sysctl=".length);
      if (value !== "net.ipv4.conf.all.src_valid_mark=1" && value !== "net.ipv4.ip_forward=1" && value !== "net.ipv6.conf.all.forwarding=1") return null;
      sysctls.push(value);
      index += token === "--sysctl" ? 2 : 1;
      continue;
    }
    if (token === "--network" || token === "--net" || token.startsWith("--network=") || token.startsWith("--net=")) {
      const value = token === "--network" || token === "--net" ? tokens[index + 1] : token.slice(token.indexOf("=") + 1);
      if ((value !== "hog-tailscale" && value !== "host" && value !== "hog-ai") || network) return null;
      network = value;
      index += token === "--network" || token === "--net" ? 2 : 1;
      continue;
    }
    if (token.startsWith("-")) return null;
    positional.push(token);
    index += 1;
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(name)) return null;
  if (!positional.length) return null;
  const image = positional[0];
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:/@-]{0,200}$/.test(image) || image.includes("..") || image.startsWith("-")) return null;
  const command = positional.slice(1);
  if (!command.length && !imageBringsCommand(image)) command.push("sleep", "infinity");
  if (command.some((part) => !/^[A-Za-z0-9_./:-]+$/.test(part))) return null;
  if (tun && !vpn) return null;
  if (ports.length > 8 || env.length > 16) return null;
  if (network && !allowedLaunchNetwork(name, image, network)) return null;
  return { name, image, ports, vpn, command, env, sysctls, network };
}

function paintLaunch(spec, status) {
  const box = $("container-command");
  if (!box || !spec) return;
  box.value = composeCommand(spec);
  if (status != null) $("container-status").textContent = status;
  $("container-error").textContent = "";
  syncLaunchButtons();
}

function fillLaunch(name, image, status, extra = {}) {
  paintLaunch({
    name,
    image,
    ports: extra.ports || [],
    vpn: Boolean(extra.vpn),
    command: Object.prototype.hasOwnProperty.call(extra, "command") ? extra.command : ["sleep", "infinity"],
    env: extra.env || [],
    sysctls: extra.sysctls || [],
    network: extra.network || "",
  }, status);
  if (extra.runtime) setLaunchRuntime(extra.runtime, { silent: true });
}

let wireguardModule = null;
let dockerRuntimeState = { engine: { ok: false, detail: "" }, desktop: { ok: false, detail: "" } };
let launchRuntime = "desktop";
let networkRuntime = "desktop";
let lastNetworkItems = [];
let lastContainerItems = [];

function runtimeDetail(side) {
  const item = dockerRuntimeState[side] || {};
  return item.detail || (side === "engine"
    ? "Docker Engine is not available."
    : "Docker Desktop is not available.");
}

function runtimeOk(side) {
  return Boolean((dockerRuntimeState[side] || {}).ok);
}

function paintRuntimeButtons(engineId, desktopId, selected) {
  const engine = $(engineId);
  const desktop = $(desktopId);
  if (!engine || !desktop) return;
  const engineReady = runtimeOk("engine");
  const desktopReady = runtimeOk("desktop");
  engine.disabled = !engineReady;
  desktop.disabled = !desktopReady;
  engine.title = engineReady ? "Run this container on native Docker Engine." : runtimeDetail("engine");
  desktop.title = desktopReady ? "Run this container on Docker Desktop." : runtimeDetail("desktop");
  engine.classList.toggle("is-on", selected === "engine");
  desktop.classList.toggle("is-on", selected === "desktop");
  engine.setAttribute("aria-pressed", selected === "engine" ? "true" : "false");
  desktop.setAttribute("aria-pressed", selected === "desktop" ? "true" : "false");
}

function applyTailscaleNetwork(runtime) {
  const box = $("container-command");
  if (!box) return;
  const spec = readLaunch(box.value);
  if (!spec || spec.name !== "tailscale" || !String(spec.image || "").toLowerCase().includes("tailscale")) return;
  if (runtime === "engine") {
    spec.network = "host";
    spec.sysctls = [];
  } else {
    spec.network = "hog-tailscale";
    const needed = ["net.ipv4.ip_forward=1", "net.ipv4.conf.all.src_valid_mark=1", "net.ipv6.conf.all.forwarding=1"];
    const have = new Set(spec.sysctls || []);
    spec.sysctls = [...(spec.sysctls || []), ...needed.filter((item) => !have.has(item))];
  }
  box.value = composeCommand(spec);
  syncLaunchButtons();
}

function setLaunchRuntime(side, options = {}) {
  if (side !== "engine" && side !== "desktop") return;
  if (!runtimeOk(side) && !options.silent) return;
  launchRuntime = side;
  paintRuntimeButtons("runtime-engine", "runtime-desktop", launchRuntime);
  const status = $("container-runtime-status");
  if (status) {
    if (!runtimeOk("engine") && !runtimeOk("desktop")) {
      status.textContent = `${runtimeDetail("engine")} ${runtimeDetail("desktop")}`;
    } else if (side === "engine" && !runtimeOk("engine")) {
      status.textContent = runtimeDetail("engine");
    } else if (side === "desktop" && !runtimeOk("desktop")) {
      status.textContent = runtimeDetail("desktop");
    } else if (side === "engine") {
      status.textContent = "Docker Engine runs containers directly on this computer. Tailscale can use the host network so your phone can usually connect directly.";
    } else {
      status.textContent = "Docker Desktop runs containers in its own virtual machine. GPU passthrough is not available there.";
    }
  }
  applyTailscaleNetwork(side);
}

function rememberRuntimes(payload) {
  if (!payload || !payload.dockerRuntimes) return;
  const engine = payload.dockerRuntimes.engine || {};
  const desktop = payload.dockerRuntimes.desktop || {};
  dockerRuntimeState = {
    engine: { ok: Boolean(engine.ok), detail: engine.detail || "" },
    desktop: { ok: Boolean(desktop.ok), detail: desktop.detail || "" },
  };
  if (!runtimeOk(launchRuntime)) {
    if (runtimeOk("engine")) launchRuntime = "engine";
    else if (runtimeOk("desktop")) launchRuntime = "desktop";
  }
  paintRuntimeButtons("runtime-engine", "runtime-desktop", launchRuntime);
  const status = $("container-runtime-status");
  if (status && !status.dataset.locked) {
    if (launchRuntime === "engine") {
      status.textContent = "Docker Engine runs containers directly on this computer. Tailscale can use the host network so your phone can usually connect directly.";
    } else {
      status.textContent = "Docker Desktop runs containers in its own virtual machine. GPU passthrough is not available there.";
    }
  }
}

function requestNetworks(side) {
  const runtime = side === "engine" || side === "desktop" ? side : networkRuntime;
  networkRuntime = runtime;
  paintRuntimeButtons("network-runtime-engine", "network-runtime-desktop", networkRuntime);
  desktopCommand(`containers:network-list:${runtime}`);
}

function paintNetworks(payload) {
  const list = $("network-list");
  const status = $("network-status");
  const error = $("network-error");
  if (!list) return;
  if (payload && Object.prototype.hasOwnProperty.call(payload, "networkRuntime") && payload.networkRuntime) {
    networkRuntime = payload.networkRuntime;
  }
  paintRuntimeButtons("network-runtime-engine", "network-runtime-desktop", networkRuntime);
  if (payload && Object.prototype.hasOwnProperty.call(payload, "networks")) {
    lastNetworkItems = Array.isArray(payload.networks) ? payload.networks : [];
  } else if (!Array.isArray(lastNetworkItems)) {
    lastNetworkItems = [];
  } else {
    return;
  }
  if (error && Object.prototype.hasOwnProperty.call(payload, "networks")) {
    error.textContent = payload.ok === false ? (payload.error || "") : "";
  }
  if (status && Object.prototype.hasOwnProperty.call(payload, "networks")) {
    status.textContent = payload.notice || "Create a network on Docker Engine or Docker Desktop, then attach a Hog container to it.";
  }
  list.replaceChildren();
  const rows = lastNetworkItems.filter((item) => !item.runtime || item.runtime === networkRuntime);
  if (!rows.length) {
    const empty = document.createElement("li");
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = runtimeOk(networkRuntime)
      ? "No networks on this runtime yet."
      : runtimeDetail(networkRuntime);
    empty.append(note);
    list.append(empty);
  } else {
    for (const item of rows) {
      const li = document.createElement("li");
      const details = document.createElement("details");
      details.className = "network-item";
      const summary = document.createElement("summary");
      summary.className = "menu-row";
      const title = document.createElement("span");
      title.textContent = item.name;
      const small = document.createElement("small");
      const bits = [item.driver, item.subnet].filter(Boolean);
      small.textContent = bits.join(" · ") || "no subnet";
      if (item.internal) small.textContent += " · internal";
      if (item.builtin) small.textContent += " · built-in";
      const count = (item.containers || []).length;
      if (count) small.textContent += count === 1 ? " · 1 container" : ` · ${count} containers`;
      summary.append(title, small);
      const meta = document.createElement("p");
      meta.className = "network-meta";
      const attached = (item.containers || []).join(", ") || "No containers attached.";
      meta.textContent = [item.gateway ? `Gateway ${item.gateway}` : "", attached].filter(Boolean).join(" · ");
      const actions = document.createElement("div");
      actions.className = "menu-actions";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "tiny";
      remove.textContent = "Delete";
      const busy = Boolean((item.containers || []).length) || Boolean(item.builtin);
      remove.disabled = busy;
      remove.title = item.builtin
        ? "Built-in Docker networks cannot be deleted."
        : (item.containers || []).length
          ? "Disconnect every container before deleting this network."
          : "Delete this unused network.";
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        if (item.builtin || (item.containers || []).length) return;
        if (!window.confirm(`Delete network ${item.name}? This only works when nothing is attached.`)) return;
        desktopCommand(`containers:network-remove:${networkRuntime}:${item.name}`);
      });
      actions.append(remove);
      details.append(summary, meta, actions);
      li.append(details);
      list.append(li);
    }
  }
  const attach = $("network-attach");
  const containerSelect = $("network-container");
  const networkSelect = $("network-attach-name");
  if (attach && containerSelect && networkSelect) {
    const containers = (lastContainerItems || []).filter((item) => (item.runtime || "desktop") === networkRuntime && item.name);
    const userNets = rows.filter((item) => item.name && !item.builtin && item.name !== "host" && item.name !== "none");
    containerSelect.replaceChildren();
    networkSelect.replaceChildren();
    for (const item of containers) {
      const option = document.createElement("option");
      option.value = item.name;
      option.textContent = item.name;
      containerSelect.append(option);
    }
    for (const item of userNets) {
      const option = document.createElement("option");
      option.value = item.name;
      option.textContent = item.name;
      networkSelect.append(option);
    }
    attach.hidden = !(containers.length && userNets.length);
  }
}

function paintWireguardSetup() {
  const row = $("wireguard-setup");
  const button = $("load-wireguard");
  if (!row || !button) return;
  const spec = readLaunch($("container-command")?.value || "");
  const wants = Boolean(spec && spec.image.toLowerCase().includes("wireguard"));
  row.hidden = !(wants && wireguardModule !== true);
  if (button.dataset.busy !== "1") {
    button.disabled = false;
    button.textContent = "Load kernel module";
  }
}

function syncLaunchButtons() {
  const button = $("vpn-toggle");
  const box = $("container-command");
  if (!button || !box) return;
  const spec = readLaunch(box.value);
  const on = Boolean(spec && spec.vpn);
  button.classList.toggle("is-on", on);
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.textContent = on ? "VPN interface on" : "VPN interface";
  paintWireguardSetup();
}

function launchBusy(busy) {
  for (const id of ["run-command", "recreate-command", "add-port", "vpn-toggle"]) {
    const node = $(id);
    if (node) node.disabled = busy;
  }
}

function sendLaunch(replace) {
  const box = $("container-command");
  const command = box ? box.value.trim() : "";
  if (!command.startsWith("docker run")) {
    $("container-error").textContent = "The command has to start with docker run.";
    return;
  }
  const spec = readLaunch(command);
  const name = spec ? spec.name : "that container";
  if (replace) {
    const saved = name === "hog-ubuntu" ? " hog-ubuntu is the saved SSH machine. Save image first if you want those files." : "";
    const ok = window.confirm(`Recreate ${name}? Docker cannot change ports on a container that already exists. This stops it, removes it, and runs this command. Files inside ${name} are deleted unless you used Save image.${saved}`);
    if (!ok) return;
  }
  $("container-error").textContent = "";
  $("container-status").textContent = replace ? `Recreating ${name}…` : `Starting ${name}…`;
  launchBusy(true);
  const runtime = launchRuntime === "engine" || launchRuntime === "desktop" ? launchRuntime : "desktop";
  desktopCommand(`containers:${replace ? "recreate" : "run"}:${runtime}:${command}`);
}

function noteCommit(commit) {
  if (!commit?.name) return;
  const text = commit.error || `Saved as ${commit.image || `${commit.name}:local`}.`;
  const error = $("container-error");
  if (error) error.textContent = text;
  for (const session of shells.values()) {
    if (session.name !== commit.name || !session.note) continue;
    session.note.textContent = text;
    if (session.save) session.save.disabled = false;
  }
}

function paintEndpointChoice(items) {
  const row = $("wireguard-endpoint");
  if (!row) return;
  const live = Array.isArray(items) && items.some((item) => {
    return item && item.name === "wireguard" && item.state === "running" && !item.reason;
  });
  row.hidden = !live;
  if (!live) return;
  for (const id of ["endpoint-lan", "endpoint-public"]) {
    const button = $(id);
    if (button && button.dataset.busy !== "1") button.disabled = false;
  }
}

function tailscaleIpText(value) {
  if (typeof value !== "string" || !value) return "";
  const parts = value.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return "";
  if (parts[0] !== 100 || parts[1] < 64 || parts[1] > 127) return "";
  return value;
}

function paintTailscaleSetup(payload) {
  const items = payload && payload.items;
  const item = Array.isArray(items) && items.find((entry) => {
    return entry && entry.name === "tailscale" && !entry.reason;
  });
  const live = Boolean(item && item.state === "running");
  const state = payload && typeof payload.tailscaleState === "string" ? payload.tailscaleState : "";
  const signedIn = live && (state === "Running" || state === "NeedsMachineAuth");
  const button = $("tailscale-up");
  const auth = $("tailscale-auth");
  const error = $("tailscale-error");
  const link = $("tailscale-login-link");
  const url = tailscaleEnableUrl((payload && payload.tailscaleLoginUrl) || "");
  if (button) {
    button.hidden = !live || signedIn;
    if (live && !signedIn && button.dataset.busy !== "1") {
      button.disabled = false;
      button.textContent = "Sign in";
    }
  }
  if (error && payload && (Object.prototype.hasOwnProperty.call(payload, "tailscaleState") || payload.openLogin)) {
    error.textContent = payload.error || "";
  }
  if (auth) {
    if (signedIn) {
      auth.textContent = state === "NeedsMachineAuth"
        ? "Tailscale is signed in. Waiting for admin approval."
        : "Tailscale is signed in. On the phone, choose hog as the exit node.";
    } else if (!item) {
      auth.textContent = "Start the tailscale container in Docker, then sign in here.";
    } else if (!live) {
      auth.textContent = "Start the tailscale container in Docker, then sign in here.";
    } else if (url) {
      auth.textContent = "Open the sign-in link, then finish login. Approve hog as an exit node in the Tailscale admin page.";
    } else {
      auth.textContent = "Press Sign in, open the link, and finish login. Approve hog as an exit node in the Tailscale admin page.";
    }
    if (payload && payload.ok && typeof payload.notice === "string" && payload.notice && (signedIn || url || payload.openLogin)) {
      auth.textContent = payload.notice;
    }
  }
  if (signedIn && state === "NeedsMachineAuth") setStatusPill("tailscale-pill", "Needs approval", "warn");
  else if (signedIn) setStatusPill("tailscale-pill", "Signed in", "ok");
  else if (live) setStatusPill("tailscale-pill", "Needs sign-in", "warn");
  else setStatusPill("tailscale-pill", "Off", "muted");
  if (link) {
    link.hidden = !url;
    link.dataset.url = url;
  }
  if (payload && payload.openLogin && url) maybeOpenTailscaleLogin(url);
}

let lastOpenedLogin = "";

function maybeOpenTailscaleLogin(url) {
  const allowed = tailscaleEnableUrl(url);
  if (!allowed || allowed === lastOpenedLogin) return;
  lastOpenedLogin = allowed;
  openTailscaleUrl(allowed);
}

function openTailscaleUrl(url) {
  const allowed = tailscaleEnableUrl(url);
  if (!allowed) return;
  // Open Tailscale login/admin inside Hog so Brave/system browser is not needed.
  if (desktopOn()) {
    createTab();
    openUrl(allowed);
    return;
  }
  desktopCommand(`open:${allowed}`);
}

let sharesOpen = false;

function tailscaleLive(items) {
  return Array.isArray(items) && items.some((item) => {
    return item && item.name === "tailscale" && item.state === "running" && !item.reason;
  });
}

function phoneHttps(url, port) {
  if (typeof url !== "string" || url.length > 160) return false;
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) return false;
  if (String(parsed.port) !== String(port)) return false;
  return /^[a-z0-9.-]+$/i.test(parsed.hostname);
}

function tailnetHttp(url, port) {
  if (typeof url !== "string" || url.length > 80) return false;
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  if (parsed.protocol !== "http:" || parsed.username || parsed.password) return false;
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) return false;
  if (String(parsed.port) !== String(port)) return false;
  const parts = parsed.hostname.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function tailscaleEnableUrl(url) {
  if (typeof url !== "string" || url.length < 30 || url.length >= 300 || /\s/.test(url)) return "";
  let parsed;
  try { parsed = new URL(url); } catch { return ""; }
  if (parsed.protocol !== "https:" || parsed.hostname !== "login.tailscale.com") return "";
  if (parsed.username || parsed.password || parsed.port) return "";
  return url;
}

let mediaCwd = "";

function mediaPathOk(path) {
  if (typeof path !== "string" || path.length > 500 || /[\\\n\r\0]/.test(path)) return false;
  if (!path) return true;
  return path.split("/").every((part) => {
    return part && part !== "." && part !== ".." && !part.startsWith(".") && part.length <= 180 && !/[/\\]/.test(part);
  });
}

function mediaNameOk(name) {
  return typeof name === "string" && name.length > 0 && name.length <= 180
    && name !== "." && name !== ".." && !name.startsWith(".") && !/[/\\\n\r\0]/.test(name);
}

function libraryLabel(path) {
  if (!path) return "~/hog-shares";
  return `~/hog-shares/${path}`;
}

function openMedia(path) {
  if (!mediaPathOk(path)) return;
  mediaCwd = path;
  updateDropHint(path);
  const status = $("media-status");
  if (status) status.textContent = path ? "Opening folder…" : "";
  desktopCommand(`containers:media-open:${path}`);
}

function updateDropHint(path) {
  const shown = mediaPathOk(path) ? path : mediaCwd;
  const target = $("share-drop-target");
  if (target) target.textContent = libraryLabel(shown);
  const creating = $("share-drop-new");
  const form = $("media-folder-form");
  const input = $("media-folder-name");
  const name = input && form && !form.hidden ? input.value.trim() : "";
  if (creating) {
    if (mediaNameOk(name) && mediaPathOk(shown)) {
      const next = shown ? `${shown}/${name}` : name;
      creating.hidden = false;
      creating.textContent = `New folder: ${libraryLabel(next)}`;
    } else {
      creating.hidden = true;
      creating.textContent = "";
    }
  }
  requestAnimationFrame(reportShareDrop);
}

function mediaMeta(item) {
  if (item.kind !== "folder") return typeof item.size === "string" ? item.size : "";
  const count = Number(item.items);
  const parts = ["Folder"];
  if (item.shared) parts.push("on the phone");
  if (Number.isInteger(count) && count >= 0) {
    const shown = count >= 100 ? "100+" : String(count);
    parts.push(shown === "1" ? "1 item" : `${shown} items`);
  }
  return parts.join(" · ");
}

function paintMediaCrumb(path) {
  const crumb = $("media-crumb");
  if (!crumb) return;
  crumb.replaceChildren();
  const root = document.createElement("button");
  root.type = "button";
  root.dataset.mediaPath = "";
  root.textContent = "Library";
  crumb.append(root);
  if (!path) return;
  let acc = "";
  const parts = path.split("/");
  parts.forEach((part, index) => {
    crumb.append(document.createTextNode(" / "));
    acc = acc ? `${acc}/${part}` : part;
    if (index === parts.length - 1) {
      const here = document.createElement("span");
      here.textContent = part;
      crumb.append(here);
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.mediaPath = acc;
    button.textContent = part;
    crumb.append(button);
  });
}

function paintMedia(payload) {
  if (!payload || !Array.isArray(payload.media) || typeof payload.mediaPath !== "string") return;
  if (!mediaPathOk(payload.mediaPath)) return;
  const list = $("media-list");
  const empty = $("media-empty");
  const status = $("media-status");
  if (!list || !empty) return;
  mediaCwd = payload.mediaPath;
  paintMediaCrumb(mediaCwd);
  updateDropHint(mediaCwd);
  if (status && typeof payload.mediaNote === "string") status.textContent = payload.mediaNote;
  empty.hidden = payload.media.length > 0;
  empty.textContent = mediaCwd
    ? "This folder is empty."
    : "Nothing in the library yet. Drop films and photos above, or use Add files.";
  list.replaceChildren();
  for (const item of payload.media) {
    if (!item || !mediaNameOk(item.name)) continue;
    if (item.kind !== "file" && item.kind !== "folder") continue;
    const full = mediaCwd ? `${mediaCwd}/${item.name}` : item.name;
    const li = document.createElement("li");
    let name;
    if (item.kind === "folder") {
      name = document.createElement("button");
      name.type = "button";
      name.className = "media-open";
      name.dataset.openPath = full;
      name.setAttribute("aria-label", `Open ${item.name}`);
    } else {
      name = document.createElement("span");
      name.className = "media-name";
    }
    name.textContent = item.name;
    const meta = document.createElement("span");
    meta.className = "media-size";
    meta.textContent = mediaMeta(item);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "tiny";
    remove.textContent = "Remove";
    remove.dataset.removePath = full;
    remove.dataset.removeKind = item.kind;
    remove.dataset.removeName = item.name;
    remove.dataset.removeShared = item.shared ? "1" : "";
    li.append(name, meta, remove);
    list.append(li);
  }
  requestAnimationFrame(reportShareDrop);
}

window.__hogMediaNote = (text) => {
  const status = $("media-status");
  if (!status || typeof text !== "string" || text.length > 240) return;
  status.textContent = text;
};

function paintJellyfinPhone(payload) {
  const host = $("jellyfin-host");
  if (!host) return;
  if (!payload) return;
  const hasUrl = Object.prototype.hasOwnProperty.call(payload, "jellyfinUrl");
  const hasIp = Object.prototype.hasOwnProperty.call(payload, "tailscaleIp");
  if (!hasUrl && !hasIp) return;
  const url = hasUrl && tailnetHttp(payload.jellyfinUrl, "8096") ? payload.jellyfinUrl : "";
  const ip = hasIp ? tailscaleIpText(payload.tailscaleIp) : "";
  if (url) host.textContent = url.replace(/^https?:\/\//, "");
  else if (ip) host.textContent = ip;
  else host.textContent = "100.—";
  const copy = $("jellyfin-copy");
  if (copy) {
    copy.hidden = !url;
    copy.dataset.url = url;
    copy.textContent = "Copy";
  }
  requestAnimationFrame(reportShareDrop);
}

function openJellyfinConnect() {
  showSettingsPage("tailscale");
  requestAnimationFrame(() => {
    const panel = $("jellyfin-connect");
    if (panel) panel.scrollIntoView({ block: "start" });
  });
}

function openTailscaleShares() {
  sharesOpen = true;
  showSettingsPage("tailscale");
  requestAnimationFrame(() => {
    const panel = $("jellyfin-connect") || $("exit-node-guide") || $("tailscale-shares");
    if (panel) panel.scrollIntoView({ block: "start" });
  });
  desktopCommand("containers:share-list");
}

function paintShares(payload) {
  const panel = $("tailscale-shares");
  if (!panel || !payload) return;
  const live = tailscaleLive(payload.items);
  const offline = $("share-offline");
  const steps = $("share-steps");
  if (offline) offline.hidden = live;
  if (steps) steps.hidden = !live;
  if (!Array.isArray(payload.shares)) return;
  const dns = $("share-dns");
  if (dns) {
    dns.textContent = payload.dns
      ? `The phone uses the Tailscale app on this same account. This computer is ${payload.dns}. Funnel stays off.`
      : "The phone uses the Tailscale app on this same account. Funnel stays off.";
  }
  const list = $("share-list");
  const empty = $("share-empty");
  if (empty) empty.hidden = payload.shares.length > 0;
  if (list) {
    list.replaceChildren();
    for (const item of payload.shares) {
      if (!item || typeof item.name !== "string" || typeof item.path !== "string") continue;
      const li = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = item.name;
      const kind = document.createElement("small");
      kind.textContent = item.kind === "network" ? "Network folder" : "On this computer";
      const path = document.createElement("small");
      path.textContent = item.path;
      li.append(title, document.createTextNode(" "), kind, document.createElement("br"), path);
      let shown = "";
      if (typeof item.url === "string" && item.url) {
        try {
          const parsed = new URL(item.url);
          if (phoneHttps(item.url, parsed.port)) shown = item.url;
        } catch { /* leave the folder unpublished in the list */ }
      }
      const link = document.createElement("code");
      link.className = "share-url";
      link.textContent = shown || "Not on the phone yet. Press Publish to the phone.";
      li.append(link);
      const row = document.createElement("div");
      row.className = "row";
      if (shown) {
        const copy = document.createElement("button");
        copy.type = "button";
        copy.className = "tiny";
        copy.textContent = "Copy link";
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(item.url);
            copy.textContent = "Copied";
          } catch {
            copy.textContent = "Select the link";
          }
        });
        row.append(copy);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "tiny";
      remove.textContent = "Stop sharing";
      remove.addEventListener("click", () => {
        if (!/^[a-z][a-z0-9-]{0,24}$/.test(item.name)) return;
        if (!window.confirm(`Stop sharing ${item.name}? The folder stays in the library.`)) return;
        desktopCommand(`containers:share-remove:${item.name}`);
      });
      row.append(remove);
      li.append(row);
      list.append(li);
    }
  }
  if (Object.prototype.hasOwnProperty.call(payload, "enableUrl")) {
    const allow = $("share-enable");
    const enable = tailscaleEnableUrl(payload.enableUrl);
    if (allow) {
      allow.hidden = !enable;
      allow.dataset.url = enable;
      if (allow.dataset.busy !== "1") allow.disabled = false;
    }
  }
  const made = payload.ok && typeof payload.notice === "string" && (payload.notice.startsWith("Created ") || payload.notice.startsWith("Sharing "));
  const form = $("share-name-form");
  const input = $("share-name");
  if (made && form) form.hidden = true;
  if (made && input) input.value = "";
}

function sendEndpoint(mode) {
  const lan = mode === "lan";
  for (const id of ["endpoint-lan", "endpoint-public"]) {
    const button = $(id);
    if (!button) continue;
    button.dataset.busy = "1";
    button.disabled = true;
  }
  $("container-error").textContent = "";
  $("container-status").textContent = lan
    ? "Writing this Wi-Fi address into a new square…"
    : "Writing the public address into a new square…";
  desktopCommand(`containers:endpoint:${lan ? "lan" : "public"}`);
}

function paintQr(codes) {
  const host = $("container-qr");
  if (!host) return;
  host.replaceChildren();
  const ready = (Array.isArray(codes) ? codes : []).filter((code) => {
    return code && typeof code.png === "string" && code.png.startsWith("data:image/png;base64,") && code.png.length < 300000;
  });
  host.hidden = ready.length === 0;
  for (const code of ready) {
    const figure = document.createElement("figure");
    const img = document.createElement("img");
    img.alt = "WireGuard setup code";
    img.src = code.png;
    const caption = document.createElement("figcaption");
    const endpoint = /^(\d{1,3}\.){3}\d{1,3}:51820$/.test(code.endpoint || "") ? code.endpoint : "";
    caption.textContent = endpoint
      ? `${code.label || "Peer"}. Scan this square. It uses ${endpoint}.`
      : `${code.label || "Peer"}. Point the phone at this square.`;
    figure.append(img, caption);
    host.append(figure);
  }
  if (ready.length) host.scrollIntoView({ block: "nearest" });
}


function paintDefaultBrowser(payload) {
  const button = $("default-browser-toggle");
  const status = $("default-browser-status");
  const error = $("default-browser-error");
  if (!button || !status || !error || !payload) return;
  if (!Object.prototype.hasOwnProperty.call(payload, "defaultBrowser")
      && !Object.prototype.hasOwnProperty.call(payload, "defaultBrowserAvailable")) {
    return;
  }
  delete button.dataset.busy;
  button.disabled = false;
  const available = payload.defaultBrowserAvailable !== false;
  const on = Boolean(payload.defaultBrowser);
  button.classList.toggle("is-on", on);
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.textContent = on ? "Using Hog as default" : "Set as default browser";
  const current = typeof payload.defaultBrowserId === "string" ? payload.defaultBrowserId : "";
  const previous = typeof payload.defaultBrowserPrevious === "string" ? payload.defaultBrowserPrevious : "";
  if (!available) {
    status.textContent = "Install the hog-browser .deb to register Hog as a browser, then try again.";
  } else if (on) {
    status.textContent = previous
      ? `Hog opens http(s) links. Turning this off restores ${previous.replace(/\.desktop$/, "")}.`
      : "Hog opens http(s) links from other apps.";
  } else if (current) {
    status.textContent = `Currently ${current.replace(/\.desktop$/, "")}. Turn this on so Hog opens http(s) links.`;
  } else {
    status.textContent = "Turn this on so Hog opens http(s) links from other apps.";
  }
  if (Object.prototype.hasOwnProperty.call(payload, "error")) {
    error.textContent = payload.error || "";
  }
  if (payload.ok && typeof payload.notice === "string" && payload.notice) {
    status.textContent = payload.notice;
  }
}

function paintJellyfinGpu(payload) {
  const button = $("jellyfin-gpu-toggle");
  const status = $("jellyfin-gpu-status");
  const error = $("jellyfin-gpu-error");
  const list = $("jellyfin-gpu-checks");
  const hint = $("jellyfin-gpu-hint");
  if (!button || !status || !error || !list || !payload) return;
  if (payload.jellyfinGpuInstallLive) {
    const liveLog = $("jellyfin-gpu-install-log");
    if (liveLog && typeof payload.jellyfinGpuInstallLog === "string") {
      liveLog.hidden = !payload.jellyfinGpuInstallLog;
      liveLog.textContent = payload.jellyfinGpuInstallLog;
      if (payload.jellyfinGpuInstallLog) liveLog.scrollTop = liveLog.scrollHeight;
    }
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(payload, "jellyfinGpu")
      && !Object.prototype.hasOwnProperty.call(payload, "jellyfinGpuChecks")) {
    return;
  }
  delete button.dataset.busy;
  button.disabled = false;
  const on = Boolean(payload.jellyfinGpu);
  const ready = Boolean(payload.jellyfinGpuReady);
  button.classList.toggle("is-on", on);
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.textContent = on ? "Using NVIDIA GPU" : "Use NVIDIA GPU";
  if (on) {
    status.textContent = "Jellyfin runs on Docker Engine with the NVIDIA GPU. Turn this off to keep it on Docker Engine without the GPU. Login and libraries do not carry over from Docker Desktop; ~/hog-shares stays the same. Use the runtime control to move it to Docker Desktop.";
  } else if (ready) {
    status.textContent = "This computer is ready. Turn this on to recreate Jellyfin on Docker Engine with --gpus all. Docker Desktop settings will not carry over.";
  } else if (payload.dockerPlatform === "windows") {
    status.textContent = "GPU transcoding needs the checks below. On Windows, Install Docker Engine sets up docker-ce in an Ubuntu or Debian WSL distro other than Salad, and Install Docker Desktop uses Docker's WSL 2 backend, which can use an NVIDIA GPU.";
  } else if (payload.dockerEngineCanInstall || payload.dockerDesktopCanInstall || payload.jellyfinGpuCanInstall) {
    status.textContent = "GPU transcoding needs the three checks below. Install Docker Engine, Install Docker Desktop, and Install NVIDIA toolkit run a fixed installer and Ubuntu asks for your password. Hog never stores that password. Docker Desktop cannot pass through the GPU.";
  } else {
    status.textContent = "GPU transcoding needs the three checks below. Copy the install commands when a check is missing. Installing Hog enables the install buttons.";
  }
  if (Object.prototype.hasOwnProperty.call(payload, "error") && (payload.jellyfinGpu === true || payload.jellyfinGpu === false || payload.jellyfinGpuChecks)) {
    error.textContent = payload.error || "";
  }
  if (payload.ok && typeof payload.notice === "string" && payload.notice && (on || Object.prototype.hasOwnProperty.call(payload, "jellyfinGpu"))) {
    if (/NVIDIA|GPU|Docker Engine|Docker Desktop \(CPU\)/.test(payload.notice)) {
      status.textContent = payload.notice;
    }
  }
  const checks = Array.isArray(payload.jellyfinGpuChecks) ? payload.jellyfinGpuChecks : [];
  list.replaceChildren();
  for (const check of checks) {
    if (!check || typeof check !== "object") continue;
    const item = document.createElement("li");
    item.classList.toggle("is-ready", Boolean(check.ok));
    const head = document.createElement("div");
    head.className = "gpu-check-head";
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = check.label || "Check";
    const detail = document.createElement("p");
    detail.className = "note";
    detail.textContent = check.detail || (check.ok ? "Ready." : "Not ready.");
    copy.append(title, detail);
    const mark = document.createElement("span");
    mark.className = "gpu-check-mark";
    mark.textContent = check.ok ? "Ready" : "Missing";
    head.append(copy, mark);
    item.append(head);
    const commands = Array.isArray(check.commands) ? check.commands.filter((line) => typeof line === "string" && line.trim()) : [];
    if (commands.length) {
      const pre = document.createElement("pre");
      pre.className = "mono";
      pre.textContent = commands.join("\n");
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "gpu-copy";
      copyBtn.textContent = "Copy commands";
      copyBtn.addEventListener("click", async () => {
        const blob = commands.join("\n");
        try {
          await navigator.clipboard.writeText(blob);
          copyBtn.textContent = "Copied";
        } catch (_err) {
          copyBtn.textContent = "Select the commands";
          const range = document.createRange();
          range.selectNodeContents(pre);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        window.setTimeout(() => {
          copyBtn.textContent = "Copy commands";
        }, 1500);
      });
      item.append(pre, copyBtn);
    }
    list.append(item);
  }
  if (hint) hint.hidden = !on;
  const toolkit = checks.find((item) => item && item.id === "toolkit");
  const installRow = $("jellyfin-gpu-install-row");
  const installBtn = $("jellyfin-gpu-install");
  const installHint = $("jellyfin-gpu-install-hint");
  if (installBtn) {
    if (payload.dockerPlatform === "windows") {
      const distro = typeof payload.dockerEngineDistro === "string" && payload.dockerEngineDistro
        ? payload.dockerEngineDistro
        : "Ubuntu";
      installBtn.dataset.platform = "windows";
      installBtn.dataset.confirm = `Install the NVIDIA Container Toolkit in ${distro}? Hog runs apt inside that WSL distro and configures Docker Engine there. Salad's distro is not changed. Docker Desktop is not changed.`;
      installBtn.dataset.status = `Installing the NVIDIA Container Toolkit in ${distro}. Docker Desktop and Salad are not changed.`;
      if (installHint) installHint.textContent = `This installs the toolkit inside ${distro} and configures Docker Engine there. Hog does not change Salad and does not change Docker Desktop.`;
    } else {
      delete installBtn.dataset.platform;
    }
  }
  if (installRow && installBtn) {
    const showInstall = Boolean(payload.jellyfinGpuCanInstall) && Boolean(toolkit) && !toolkit.ok;
    installRow.hidden = !showInstall;
    if (installBtn.dataset.busy !== "1") {
      installBtn.disabled = !showInstall;
      installBtn.textContent = "Install NVIDIA toolkit";
    }
  }
  const log = $("jellyfin-gpu-install-log");
  if (log) {
    const textLog = typeof payload.jellyfinGpuInstallLog === "string" ? payload.jellyfinGpuInstallLog : "";
    log.hidden = !textLog;
    log.textContent = textLog;
    if (textLog) log.scrollTop = log.scrollHeight;
  }
  if (installBtn) {
    // Clear busy after a result that included install fields or a fresh check list.
    if (Object.prototype.hasOwnProperty.call(payload, "jellyfinGpuInstallLog")
        || Object.prototype.hasOwnProperty.call(payload, "jellyfinGpuChecks")) {
      if (installBtn.dataset.busy === "1" && (payload.ok === true || payload.ok === false)) {
        delete installBtn.dataset.busy;
        if (installRow && !installRow.hidden) {
          installBtn.disabled = false;
          installBtn.textContent = "Install NVIDIA toolkit";
        }
      }
    }
  }
}

function setStatusPill(id, label, tone) {
  const el = $(id);
  if (!el) return;
  el.hidden = false;
  el.textContent = label;
  el.className = `status-pill${tone ? ` is-${tone}` : ""}`;
}

function applyWindowsDockerCopy(payload) {
  if (!payload || payload.dockerPlatform !== "windows") return;
  const rows = [
    ["docker-wsl-install", "dockerWslInstallConfirm", "dockerWslInstallWaiting"],
    ["docker-engine-install", "dockerEngineInstallConfirm", "dockerEngineInstallWaiting"],
    ["docker-desktop-install", "dockerDesktopInstallConfirm", "dockerDesktopInstallWaiting"],
    ["docker-group-join", "dockerGroupInstallConfirm", "dockerGroupInstallWaiting"],
  ];
  for (const [id, confirmKey, waitingKey] of rows) {
    const button = $(id);
    if (!button) continue;
    if (typeof payload[confirmKey] === "string" && payload[confirmKey]) button.dataset.confirm = payload[confirmKey];
    if (typeof payload[waitingKey] === "string" && payload[waitingKey]) button.dataset.waiting = payload[waitingKey];
    if (typeof payload.dockerInstallLogWait === "string" && payload.dockerInstallLogWait) {
      button.dataset.logWait = payload.dockerInstallLogWait;
    }
  }
}

function paintDocker(payload) {
  const state = $("docker-state");
  const button = $("start-docker");
  if (!state || !button || typeof payload.docker !== "boolean") return;
  applyWindowsDockerCopy(payload);
  rememberRuntimes(payload);
  const engine = dockerRuntimeState.engine || {};
  const desktop = dockerRuntimeState.desktop || {};
  const desktopOn = Boolean(desktop.ok) || payload.docker;
  button.hidden = desktopOn;
  button.disabled = false;
  button.textContent = "Start Docker";
  const parts = [];
  if (engine.ok) parts.push("Docker Engine is running.");
  else if (engine.detail) parts.push(engine.detail);
  if (desktop.ok || payload.docker) parts.push("Docker Desktop is running.");
  else if (desktop.available) parts.push("Docker Desktop is not running. Start it here if you want Desktop containers.");
  else parts.push("Docker Desktop is not installed.");
  state.textContent = payload.dockerInstallLive
    ? "Installer output is in the terminal below."
    : parts.join(" ");
  if (payload.dockerInstallLive) setStatusPill("docker-pill", "Installing", "warn");
  else if (engine.ok || desktop.ok || payload.docker) setStatusPill("docker-pill", "Running", "ok");
  else if (engine.available || desktop.available) setStatusPill("docker-pill", "Stopped", "warn");
  else setStatusPill("docker-pill", "Not installed", "muted");
  const engineBtn = $("docker-engine-install");
  const desktopBtn = $("docker-desktop-install");
  const groupBtn = $("docker-group-join");
  const wslBtn = $("docker-wsl-install");
  const row = $("docker-install-row");
  const hint = $("docker-install-hint");
  const log = $("docker-install-log");
  const showEngine = Boolean(payload.dockerEngineCanInstall) && !engine.ok && !engine.available;
  const showDesktop = Boolean(payload.dockerDesktopCanInstall) && !desktop.available && !desktop.ok;
  const showGroup = Boolean(payload.dockerGroupCanJoin);
  const showWsl = Boolean(payload.dockerWslCanInstall);
  if (log && Object.prototype.hasOwnProperty.call(payload, "dockerInstallLog")) {
    const textLog = typeof payload.dockerInstallLog === "string" ? payload.dockerInstallLog : "";
    log.hidden = !textLog;
    log.textContent = textLog;
    if (textLog) log.scrollTop = log.scrollHeight;
    if (payload.dockerInstallLive) {
      for (const installBtn of [engineBtn, desktopBtn, groupBtn, wslBtn]) {
        if (installBtn && installBtn.dataset.busy === "1") installBtn.textContent = "Installing…";
      }
    }
    if (payload.ok === true || payload.ok === false) {
      for (const installBtn of [engineBtn, desktopBtn, groupBtn, wslBtn]) {
        if (installBtn && installBtn.dataset.busy === "1") delete installBtn.dataset.busy;
      }
    }
  }
  const engineBusy = Boolean(engineBtn && engineBtn.dataset.busy === "1");
  const desktopBusy = Boolean(desktopBtn && desktopBtn.dataset.busy === "1");
  const groupBusy = Boolean(groupBtn && groupBtn.dataset.busy === "1");
  const wslBusy = Boolean(wslBtn && wslBtn.dataset.busy === "1");
  if (engineBtn && !engineBusy) {
    engineBtn.hidden = !showEngine;
    engineBtn.disabled = !showEngine;
    engineBtn.textContent = "Install Docker Engine";
  }
  if (desktopBtn && !desktopBusy) {
    desktopBtn.hidden = !showDesktop;
    desktopBtn.disabled = !showDesktop;
    desktopBtn.textContent = "Install Docker Desktop";
  }
  if (groupBtn && !groupBusy) {
    groupBtn.hidden = !showGroup;
    groupBtn.disabled = !showGroup;
    groupBtn.textContent = "Add me to the docker group";
  }
  if (wslBtn && !wslBusy) {
    wslBtn.hidden = !showWsl;
    wslBtn.disabled = !showWsl;
    wslBtn.textContent = "Install WSL";
  }
  if (row) row.hidden = !(showEngine || showDesktop || showGroup || showWsl || engineBusy || desktopBusy || groupBusy || wslBusy);
  if (hint) {
    const notes = [];
    const windows = payload.dockerPlatform === "windows";
    if (showEngine || engineBusy) {
      notes.push(windows && payload.dockerEngineInstallHint
        ? payload.dockerEngineInstallHint
        : "Install Docker Engine steps aside so Ubuntu can ask for your password, then adds docker-ce beside Docker Desktop and puts you in the docker group. Log out and back in after it finishes. GPU passthrough uses Engine.");
    }
    if (showDesktop || desktopBusy) {
      notes.push(windows && payload.dockerDesktopInstallHint
        ? payload.dockerDesktopInstallHint
        : "Install Docker Desktop steps aside for Ubuntu's password dialog. Desktop puts containers in a virtual machine, and that virtual machine cannot pass through the NVIDIA GPU.");
    }
    if (showGroup || groupBusy) {
      notes.push(windows && payload.dockerGroupInstallHint
        ? payload.dockerGroupInstallHint
        : "Add me to the docker group steps aside for Ubuntu's password dialog. Log out and back in after it finishes.");
    }
    if (showWsl || wslBusy) {
      notes.push(windows && payload.dockerWslInstallHint
        ? payload.dockerWslInstallHint
        : "Install WSL enables the Windows subsystem. Hog does not shut WSL down or restart the PC.");
    }
    hint.hidden = !notes.length;
    if (notes.length) hint.textContent = notes.join(" ");
  }
}

function paintUpdate(payload) {
  const status = $("hog-update-status");
  const error = $("hog-update-error");
  const check = $("hog-update-check");
  const install = $("hog-update-install");
  const restart = $("hog-update-restart");
  const manual = $("hog-update-manual");
  const link = $("hog-update-link");
  const command = $("hog-update-command");
  const log = $("hog-update-log");
  const badge = $("hog-update-menu-badge");
  const gear = $("settings-btn");
  if (!status || !payload || !Object.prototype.hasOwnProperty.call(payload, "currentVersion")) return;
  if (check) {
    delete check.dataset.busy;
    check.disabled = false;
  }
  if (install) delete install.dataset.busy;
  const current = payload.currentVersion || "";
  const latest = payload.latestVersion || "";
  const available = Boolean(payload.updateAvailable);
  const canInstall = Boolean(payload.updateCanInstall);
  const helperReady = Boolean(payload.updateHelperReady);
  const needRestart = Boolean(payload.updateRestart);
  if (payload.notice) status.textContent = payload.notice;
  else if (current && latest && available) status.textContent = `This is Hog ${current}. Hog ${latest} is available.`;
  else if (current) status.textContent = `This is Hog ${current}.`;
  else status.textContent = "Hog could not read its current version.";
  if (error) error.textContent = payload.ok === false ? (payload.error || "") : "";
  if (install) {
    install.hidden = !(canInstall && !needRestart);
    install.disabled = install.hidden;
  }
  if (restart) {
    restart.hidden = !needRestart;
    restart.disabled = false;
  }
  if (check) check.hidden = needRestart;
  if (link) {
    const url = typeof payload.releaseUrl === "string" && payload.releaseUrl
      ? payload.releaseUrl
      : "https://github.com/warthog-network/hog-browser/releases/latest";
    link.setAttribute("href", url);
  }
  if (command) command.textContent = payload.manualCommand || "";
  if (manual) manual.hidden = !(available && !helperReady && (payload.manualCommand || payload.releaseUrl));
  if (log) {
    const text = payload.updateLog || "";
    log.hidden = !text;
    log.textContent = text;
  }
  if (gear) gear.classList.toggle("has-update", available && !needRestart);
  if (badge) badge.hidden = !(available && !needRestart);
  if (payload.ok === false && !current) setStatusPill("hog-update-pill", "Problem", "bad");
  else if (needRestart) setStatusPill("hog-update-pill", "Restart", "warn");
  else if (available) setStatusPill("hog-update-pill", "Update", "warn");
  else if (current) setStatusPill("hog-update-pill", "Current", "ok");
  else setStatusPill("hog-update-pill", "Checking", "muted");
}

function openHogRelease(url) {
  let allowed = "";
  try {
    const parsed = new URL(String(url || ""));
    if (parsed.protocol !== "https:") return;
    if (parsed.hostname !== "github.com") return;
    if (!parsed.pathname.startsWith("/warthog-network/hog-browser/releases")) return;
    allowed = parsed.toString();
  } catch {
    return;
  }
  if (typeof createTab === "function") createTab();
  if (typeof openUrl === "function") openUrl(allowed);
}


const ACCORDION_KEY = "hog-settings-accordions";
const ACCORDION_DEFAULTS = {
  "container-images": true,
  "container-advanced": false,
  "network-create-wrap": false,
  "network-attach-wrap": false,
  "exit-node-guide": false,
  "ai-group-mid": true,
  "ai-group-small": false,
  "ai-group-large": false,
  "ai-group-pull": false,
  "ai-group-installed": true,
  "ai-editor-advanced": false,
  "ai-code-advanced": false,
  "ai-fold-ollama": true,
  "ai-fold-tailnet": true,
  "ai-fold-webui": false,
  "ai-fold-editor": false,
  "ai-fold-code": false,
  "ai-fold-models": false,
};

function accordionOpen(id, fallback) {
  if (!id) return fallback;
  try {
    const saved = JSON.parse(localStorage.getItem(ACCORDION_KEY) || "{}");
    if (saved && typeof saved === "object" && Object.prototype.hasOwnProperty.call(saved, id)) {
      return Boolean(saved[id]);
    }
  } catch {}
  if (Object.prototype.hasOwnProperty.call(ACCORDION_DEFAULTS, id)) return ACCORDION_DEFAULTS[id];
  return fallback;
}

function rememberAccordion(el) {
  if (!el || !el.id || el.dataset.accordionBound === "1") return;
  el.dataset.accordionBound = "1";
  el.addEventListener("toggle", () => {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(ACCORDION_KEY) || "{}") || {};
    } catch {
      saved = {};
    }
    saved[el.id] = el.open;
    localStorage.setItem(ACCORDION_KEY, JSON.stringify(saved));
  });
}

function pruneAccordions() {
  // Older versions saved panels that no longer exist (for example the AI page).
  try {
    const saved = JSON.parse(localStorage.getItem(ACCORDION_KEY) || "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
      localStorage.removeItem(ACCORDION_KEY);
      return;
    }
    let changed = false;
    for (const id of Object.keys(saved)) {
      if (id.startsWith("ai-") && !document.getElementById(id)) {
        delete saved[id];
        changed = true;
      }
    }
    if (changed) localStorage.setItem(ACCORDION_KEY, JSON.stringify(saved));
  } catch {
    try { localStorage.removeItem(ACCORDION_KEY); } catch {}
  }
}

function restoreAccordions() {
  pruneAccordions();
  document.querySelectorAll("#browser-settings details[id], #ai-panel details[id]").forEach((el) => {
    el.open = accordionOpen(el.id, el.open);
    rememberAccordion(el);
  });
}

function showToast(message, kind) {
  const host = $("hog-toasts");
  const text = String(message || "").trim();
  if (!host || !text) return;
  const item = document.createElement("div");
  item.className = `hog-toast is-${kind === "error" ? "error" : "ok"}`;
  item.setAttribute("role", "status");
  item.textContent = text;
  host.append(item);
  setTimeout(() => item.classList.add("is-out"), 3600);
  setTimeout(() => item.remove(), 4200);
}

let lastToastKey = "";
function maybeToast(payload) {
  if (!payload) return;
  const failed = payload.ok === false;
  const message = failed ? (payload.error || "") : (payload.notice || "");
  if (!message) return;
  if (!Object.prototype.hasOwnProperty.call(payload, "notice") && !failed) return;
  const key = `${failed ? "error" : "ok"}:${message}`;
  if (key === lastToastKey) return;
  lastToastKey = key;
  showToast(message, failed ? "error" : "ok");
}

function setProgress(barId, fillId, textId, info) {
  const bar = $(barId);
  const fill = $(fillId);
  const text = $(textId);
  if (!bar) return;
  if (!info || !info.status) {
    bar.hidden = true;
    bar.classList.remove("is-indeterminate");
    if (fill) fill.style.width = "0%";
    return;
  }
  bar.hidden = false;
  const pct = Number.isInteger(info.percent) ? info.percent : null;
  if (pct == null) {
    bar.classList.add("is-indeterminate");
    if (fill) fill.style.width = "";
  } else {
    bar.classList.remove("is-indeterminate");
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }
  if (text) {
    const label = [info.name || info.image || "", info.status, pct != null ? `${pct}%` : ""].filter(Boolean).join(" · ");
    text.textContent = label;
  }
}

function closeKebabs(except) {
  document.querySelectorAll(".kebab-menu").forEach((menu) => {
    if (except && menu === except) return;
    menu.hidden = true;
    const button = menu.parentElement?.querySelector(".kebab");
    if (button) button.setAttribute("aria-expanded", "false");
  });
}

function statusPill(label, kind) {
  const pill = document.createElement("span");
  pill.className = `pill${kind ? ` is-${kind}` : ""}`;
  pill.textContent = label;
  return pill;
}

const MODEL_NAME_RE = /^(?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/){0,2}[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[a-z0-9]+(?:[._-][a-z0-9]+)*)?$/;
const CODE_CHAT_DEFAULT_MODEL = "qwen2.5-coder:14b";
const CODE_CHAT_PORTS = ["8501", "8502", "8503", "8504"];
const CODE_CHAT_MODEL_RE = MODEL_NAME_RE;
let codeChatBusy = false;
let codeChatImage = null;

function openVscodeDownload(url) {
  let allowed = "";
  try {
    const parsed = new URL(String(url || "https://code.visualstudio.com/"));
    if (parsed.protocol !== "https:") return;
    if (parsed.hostname !== "code.visualstudio.com" && parsed.hostname !== "www.code.visualstudio.com") return;
    if (parsed.pathname && parsed.pathname !== "/") return;
    if (parsed.search || parsed.hash || parsed.port) return;
    if (parsed.username || parsed.password) return;
    allowed = `https://${parsed.hostname}/`;
  } catch {
    return;
  }
  if (typeof createTab === "function") createTab();
  if (typeof openUrl === "function") openUrl(allowed);
}

function openOllamaLibrary(url) {
  let allowed = "";
  try {
    const parsed = new URL(String(url || "https://ollama.com/library"));
    if (parsed.protocol !== "https:") return;
    if (parsed.hostname !== "ollama.com" && parsed.hostname !== "www.ollama.com") return;
    if (parsed.pathname !== "/library" && !parsed.pathname.startsWith("/library/")) return;
    if (parsed.search || parsed.hash || parsed.port) return;
    if (parsed.username || parsed.password) return;
    allowed = `https://${parsed.hostname}${parsed.pathname}`;
  } catch {
    return;
  }
  if (typeof createTab === "function") createTab();
  if (typeof openUrl === "function") openUrl(allowed);
}

function startAiPull(name) {
  const model = String(name || "").trim().toLowerCase();
  if (!MODEL_NAME_RE.test(model) || model.length > 80 || model.includes("..")) {
    showToast("Use a model name like qwen2.5:14b.", "error");
    const error = $("ai-error");
    if (error) error.textContent = "Use a model name like qwen2.5:14b.";
    return;
  }
  const warning = $("ai-disk-warning");
  if (warning && !warning.hidden && !window.confirm(`${warning.textContent} Pull ${model} anyway?`)) return;
  const input = $("ai-pull-name");
  if (input) input.value = model;
  const error = $("ai-error");
  if (error) error.textContent = "";
  const status = $("ai-status");
  if (status) status.textContent = `Downloading ${model}…`;
  setProgress("ai-pull-bar", "ai-pull-bar-fill", "ai-pull-progress", { name: model, status: "Starting download…", percent: null });
  desktopCommand(`containers:ai-pull:${model}`);
}

function fitPill(fit) {
  if (fit === "fits") return statusPill("Fits GPU", "fits");
  if (fit === "tight") return statusPill("Tight", "tight");
  if (fit === "over") return statusPill("Needs more VRAM", "over");
  return statusPill("CPU", "cpu");
}

function aiGroupSummary(title, blurb) {
  const summary = document.createElement("summary");
  const heading = document.createElement("span");
  heading.className = "ai-group-title";
  heading.textContent = title;
  summary.append(heading);
  if (blurb) {
    const note = document.createElement("span");
    note.className = "ai-group-blurb";
    note.textContent = blurb;
    summary.append(note);
  }
  return summary;
}

function paintAiCatalog(ai) {
  const host = $("ai-catalog");
  if (!host) return;
  host.replaceChildren();
  const groups = Array.isArray(ai.groups) && ai.groups.length
    ? ai.groups
    : [
        { id: "mid", title: "Around 9–10 GB", blurb: "A good fit for 12 GB of video memory." },
        { id: "small", title: "Smaller and faster", blurb: "Lighter models that leave more room for context." },
        { id: "large", title: "Larger (partly CPU, slow)", blurb: "These usually spill into system RAM on a 12 GB card and run slowly." },
      ];
  const openByDefault = { mid: true, small: false, large: false };
  const suggestions = Array.isArray(ai.suggestions) ? ai.suggestions : [];
  for (const group of groups) {
    const rows = suggestions.filter((item) => item && item.group === group.id);
    if (!rows.length) continue;
    const groupKey = /^[a-z0-9-]{1,32}$/.test(String(group.id || "")) ? `ai-group-${group.id}` : "";
    const wrap = document.createElement("details");
    wrap.className = "ai-group";
    wrap.dataset.group = group.id || "";
    if (groupKey) {
      wrap.id = groupKey;
      wrap.open = accordionOpen(groupKey, openByDefault[group.id] === true);
      rememberAccordion(wrap);
    }
    wrap.append(aiGroupSummary(group.title || "Models", group.blurb || ""));
    const list = document.createElement("ul");
    list.className = "ai-model-list";
    for (const item of rows) {
      const li = document.createElement("li");
      li.className = "ai-model";
      const copy = document.createElement("div");
      copy.className = "ai-model-copy";
      const title = document.createElement("strong");
      title.textContent = item.label || item.name;
      const meta = document.createElement("small");
      meta.textContent = [item.blurb, item.name, item.disk ? `~${item.disk} download` : "", item.category].filter(Boolean).join(" · ");
      copy.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "ai-model-actions";
      if (item.installed) actions.append(statusPill("Installed", "running"));
      actions.append(fitPill(item.fit));
      const pull = document.createElement("button");
      pull.type = "button";
      pull.className = "tiny";
      pull.textContent = item.installed ? "Pull again" : "Pull";
      pull.addEventListener("click", () => startAiPull(item.name));
      actions.append(pull);
      li.append(copy, actions);
      list.append(li);
    }
    wrap.append(list);
    host.append(wrap);
  }
}

function runAiPreset(kind) {
  const ollama = kind !== "hog-open-webui";
  const name = ollama ? "hog-ollama" : "hog-open-webui";
  const image = ollama ? "ollama/ollama:latest" : "ghcr.io/open-webui/open-webui:main";
  const existing = (lastContainerItems || []).find((item) => item && item.name === name);
  if (existing && existing.state === "running") return;
  if (existing && existing.state && existing.state !== "missing") {
    desktopCommand(`containers:start:${name}`);
    return;
  }
  const preferEngine = runtimeOk("engine") && (!existing || existing.runtime === "engine");
  const runtime = preferEngine ? "engine" : (runtimeOk("desktop") ? "desktop" : "engine");
  const status = ollama
    ? (preferEngine
      ? "Ollama will run on Docker Engine. The GPU is used when the toolkit is ready. Its API stays on 127.0.0.1."
      : "Ollama will run on Docker Desktop on the CPU. Its API stays on 127.0.0.1.")
    : "Open WebUI will join the hog-ai network, listen on 127.0.0.1, and be served to your phone over Tailscale only. The first account you create becomes the admin.";
  fillLaunch(name, image, status, {
    ports: ollama
      ? [{ bind: "127.0.0.1", host: "11434", dest: "11434", proto: "tcp" }]
      : [{ bind: "127.0.0.1", host: "3000", dest: "8080", proto: "tcp" }],
    command: [],
    env: ollama ? [] : ["OLLAMA_BASE_URL=http://hog-ollama:11434"],
    network: "hog-ai",
    runtime,
  });
  sendLaunch(false);
}

function paintAiEditor(ai) {
  const editor = (ai && ai.editor) || {};
  const host = $("ai-editor-pills");
  if (host) {
    host.replaceChildren();
    host.append(statusPill(editor.found ? "Editor found" : "Editor missing", editor.found ? "running" : "stopped"));
    host.append(statusPill(editor.continueInstalled ? "Continue installed" : "Continue not installed", editor.continueInstalled ? "running" : "stopped"));
    host.append(statusPill(editor.ollamaRunning ? "Ollama running" : "Ollama not running", editor.ollamaRunning ? "running" : "stopped"));
  }
  const missing = Array.isArray(editor.missingModels) ? editor.missingModels.filter(Boolean) : [];
  const note = $("ai-editor-note");
  if (note) {
    let text = "";
    if (editor.found && editor.label) text = editor.label;
    if (editor.modelsKnown && missing.length) {
      const list = missing.join(", ");
      text = text ? `${text}. Missing models: ${list}.` : `Missing models: ${list}.`;
    }
    note.hidden = !text;
    note.textContent = text;
  }
  const missingWrap = $("ai-editor-missing");
  if (missingWrap) missingWrap.hidden = Boolean(editor.found);
  const install = $("ai-editor-install");
  if (install) {
    install.hidden = !editor.found;
    install.disabled = false;
    install.textContent = editor.continueInstalled ? "Continue is installed" : "Install Continue";
    if (editor.continueInstalled) install.disabled = true;
  }
  const reinstall = $("ai-editor-reinstall");
  if (reinstall) reinstall.hidden = !editor.found;
  const connect = $("ai-editor-connect");
  if (connect) connect.disabled = false;
  const pull = $("ai-editor-pull");
  if (pull) {
    const show = Boolean(editor.modelsKnown && missing.length);
    pull.hidden = !show;
    pull.disabled = false;
    if (show) pull.textContent = missing.length === 1 ? `Pull ${missing[0]}` : `Pull missing models (${missing.length})`;
  }
  const href = (editor.downloadUrl || "https://code.visualstudio.com/").trim();
  ["ai-editor-get", "ai-editor-download-link"].forEach((id) => {
    const link = $(id);
    if (link) link.setAttribute("href", href);
  });
}

function codeChatUrl(raw) {
  let parsed;
  try {
    parsed = new URL(String(raw || ""));
  } catch {
    return "";
  }
  if (parsed.protocol !== "http:" || parsed.hostname !== "127.0.0.1") return "";
  if (!CODE_CHAT_PORTS.includes(parsed.port)) return "";
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return "";
  if (parsed.pathname && parsed.pathname !== "/") return "";
  return `http://127.0.0.1:${parsed.port}/`;
}

function codeChatModelOptions(code) {
  const info = code || {};
  const names = [];
  const add = (value) => {
    const name = String(value || "").trim().toLowerCase();
    if (!name || name.length > 80 || name.includes("embed") || !CODE_CHAT_MODEL_RE.test(name)) return;
    if (!names.includes(name)) names.push(name);
  };
  (Array.isArray(info.models) ? info.models : []).forEach(add);
  if (!names.length) add(info.model || info.defaultModel || CODE_CHAT_DEFAULT_MODEL);
  const preferred = String(info.model || info.defaultModel || CODE_CHAT_DEFAULT_MODEL).toLowerCase();
  const selected = names.includes(preferred) ? preferred : (names.includes(CODE_CHAT_DEFAULT_MODEL) ? CODE_CHAT_DEFAULT_MODEL : (names[0] || ""));
  return { names, selected };
}

function codeChatStartCommand(model, folder) {
  const name = String(model || "").trim().toLowerCase();
  const path = String(folder || "").trim();
  if (!name || name.length > 80 || name.includes("embed") || !CODE_CHAT_MODEL_RE.test(name)) return "";
  if (!path || path.length > 1024 || /[\n\r\0]/.test(path)) return "";
  if (!path.startsWith("/") && !path.startsWith("~/")) return "";
  return `containers:ai-code-start:${JSON.stringify({ model: name, folder: path })}`;
}

function paintAiCode(ai, payload) {
  const code = (ai && ai.code) || null;
  if (!code) return;
  const running = Boolean(code.running);
  const pills = $("ai-code-pills");
  if (pills) {
    pills.replaceChildren();
    if (code.imagePresent === true || code.imagePresent === false) codeChatImage = code.imagePresent;
    if (running) codeChatImage = true;
    if (codeChatImage === true) pills.append(statusPill("Image ready", "running"));
    else if (codeChatImage === false) pills.append(statusPill("Image not downloaded", "stopped"));
    else pills.append(statusPill("Image", "stopped"));
    pills.append(statusPill(running ? "Running" : (code.state && code.state !== "missing" ? code.state : "Stopped"), running ? "running" : "stopped"));
    const shownModel = running ? (code.runningModel || code.model) : code.model;
    if (shownModel) pills.append(statusPill(`Model: ${shownModel}`, "engine"));
  }
  const select = $("ai-code-model");
  const keepOptions = !code.modelsKnown && select && select.options.length > 1;
  if (select && !keepOptions && select.dataset.dirty !== "1" && document.activeElement !== select) {
    const { names, selected } = codeChatModelOptions(code);
    select.replaceChildren();
    for (const name of names) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      select.append(option);
    }
    if (selected) select.value = selected;
  }
  const input = $("ai-code-folder");
  if (input && input.dataset.dirty !== "1" && document.activeElement !== input && code.folder) {
    input.value = code.folder;
  }
  const gitNote = $("ai-code-git-note");
  if (gitNote) {
    let text = "";
    if (code.folderError) text = code.folderError;
    else if (code.folder && code.git === "none") text = "This folder is not a git repo. Aider will run git init and commit each edit, which is how you undo changes. Run git init yourself first if you prefer.";
    gitNote.hidden = !text;
    gitNote.textContent = text;
  }
  const note = $("ai-code-note");
  if (note) {
    let text = "";
    if (running && code.runningFolder) text = `Chatting about ${code.runningFolder}${code.localUrl ? ` at ${code.localUrl}` : ""}.`;
    else if (!code.ollamaRunning) text = "Start Ollama first. Code chat uses its models.";
    else if (code.modelsKnown && !(code.models || []).length) text = "No chat models are installed yet. Pull qwen2.5-coder:14b from the library below.";
    note.hidden = !text;
    note.textContent = text;
  }
  const pull = payload && payload.codePull;
  const pulling = Boolean(pull && pull.status && pull.percent !== 100);
  if (pull) setProgress("ai-code-bar", "ai-code-bar-fill", "ai-code-progress", pull.status ? pull : null);
  if (pull && !pull.status) codeChatBusy = false;
  if (payload && payload.ok === false) codeChatBusy = false;
  const start = $("ai-code-start");
  if (start) {
    start.disabled = codeChatBusy;
    start.textContent = codeChatBusy ? (pulling ? "Downloading…" : "Starting…") : (running ? "Restart" : "Start");
  }
  const open = $("ai-code-open");
  if (open) {
    const url = codeChatUrl(code.localUrl);
    open.hidden = !(running && url);
    open.dataset.url = url;
  }
  const stop = $("ai-code-stop");
  if (stop) {
    stop.hidden = !running;
    stop.disabled = false;
  }
  const browse = $("ai-code-browse");
  if (browse) browse.disabled = false;
}

let aiChatBusy = false;
let webuiWait = 0;

function armWebuiWait() {
  if (webuiWait) return;
  let tries = 0;
  webuiWait = setInterval(() => {
    tries += 1;
    const button = $("ai-run-webui");
    const still = button && button.textContent === "Open WebUI is starting…";
    if (!still || tries > 40) {
      clearInterval(webuiWait);
      webuiWait = 0;
      return;
    }
    desktopCommand("containers:list");
  }, 1000);
}

function paintAiTailnet(ai) {
  const net = (ai && ai.tailnet) || {};
  const pills = $("ai-tailnet-pills");
  if (pills) {
    pills.replaceChildren();
    if (net.shared) pills.append(statusPill("API on tailnet", "tailnet"));
    else if (net.tailscale) pills.append(statusPill("Tailscale on", "engine"));
    else pills.append(statusPill("Tailscale off", "stopped"));
  }
  const url = $("ai-tailnet-url");
  const lines = [net.apiUrl, net.dnsUrl].filter(Boolean);
  if (url) {
    url.hidden = !lines.length;
    url.textContent = lines.length ? `API ${lines.join(" · ")}` : "";
  }
  const share = $("ai-tailnet-share");
  if (share) share.hidden = Boolean(net.shared);
  const stop = $("ai-tailnet-stop");
  if (stop) stop.hidden = !net.shared;
  const copy = $("ai-tailnet-copy");
  if (copy) {
    copy.hidden = !net.apiUrl;
    copy.dataset.url = net.apiUrl || "";
  }
}

function paintAiChatModels(ai) {
  const list = $("ai-chat-models");
  const input = $("ai-chat-model");
  if (!list || !input) return;
  const names = [];
  for (const item of Array.isArray(ai.models) ? ai.models : []) {
    const name = String(item && item.name || "").trim().toLowerCase();
    if (!name || name.includes("embed") || !MODEL_NAME_RE.test(name) || names.includes(name)) continue;
    names.push(name);
  }
  list.replaceChildren();
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    list.append(option);
  }
  if (!input.value && names.length && document.activeElement !== input) input.value = names[0];
}

function appendAiChat(kind, text) {
  const log = $("ai-chat-log");
  const lineText = String(text || "").trim();
  if (!log || !lineText) return;
  const line = document.createElement("p");
  line.className = kind === "user" ? "is-user" : "is-model";
  line.textContent = lineText;
  log.append(line);
  while (log.children.length > 20) log.removeChild(log.firstElementChild);
  log.scrollTop = log.scrollHeight;
}

function paintAi(payload) {
  if (!payload || !payload.ai) return;
  const ai = payload.ai;
  const gpu = ai.gpu || {};
  const notice = $("ai-gpu-notice");
  if (notice) notice.textContent = gpu.notice || "";
  const disk = $("ai-disk-warning");
  if (disk) {
    const warning = (ai.disk && ai.disk.warning) || "";
    disk.hidden = !warning;
    disk.textContent = warning;
  }
  const status = $("ai-status");
  if (status && Object.prototype.hasOwnProperty.call(payload, "notice")) {
    status.textContent = payload.notice || "";
  }
  const error = $("ai-error");
  if (error && (Object.prototype.hasOwnProperty.call(payload, "ai") || Object.prototype.hasOwnProperty.call(payload, "error"))) {
    error.textContent = payload.ok === false ? (payload.error || "") : (ai.modelsError || "");
  }
  const paintService = (id, item, extra) => {
    const host = $(id);
    if (!host || !item) return;
    host.replaceChildren();
    const state = item.state || "missing";
    host.append(statusPill(state === "running" ? "Running" : state === "missing" ? "Not created" : state, state === "running" ? "running" : "stopped"));
    if (item.runtime) host.append(statusPill(item.runtime === "engine" ? "Engine" : "Desktop", item.runtime === "engine" ? "engine" : "desktop"));
    if (item.gpu) host.append(statusPill("GPU", "gpu"));
    (extra || []).forEach((pill) => host.append(pill));
  };
  paintService("ai-ollama-pills", ai.ollama);
  paintAiTailnet(ai);
  const webuiExtra = [];
  if (ai.openWebui && ai.openWebui.phoneUrl) webuiExtra.push(statusPill("Tailnet", "tailnet"));
  paintService("ai-webui-pills", ai.openWebui, webuiExtra);
  paintAiEditor(ai);
  paintAiCode(ai, payload);
  const urlLine = $("ai-webui-url");
  const openBtn = $("ai-open-webui");
  const copyBtn = $("ai-copy-webui");
  const local = ai.openWebui && ai.openWebui.localUrl;
  const phone = ai.openWebui && ai.openWebui.phoneUrl;
  const starting = Boolean(ai.openWebui && ai.openWebui.starting);
  if (urlLine) {
    const lines = [local ? `This computer: ${local}` : "", phone ? `Phone: ${phone}` : ""].filter(Boolean);
    if (!lines.length && starting) lines.push("Still starting. The chat page opens once it answers.");
    urlLine.hidden = !lines.length;
    urlLine.textContent = lines.join(" · ");
  }
  if (openBtn) {
    openBtn.hidden = !local;
    openBtn.dataset.url = local || "";
  }
  if (copyBtn) {
    copyBtn.hidden = !phone;
    copyBtn.dataset.url = phone || "";
  }
  const runOllama = $("ai-run-ollama");
  if (runOllama) {
    const running = Boolean(ai.ollama && ai.ollama.state === "running");
    runOllama.textContent = running ? "Ollama is running" : "Run Ollama";
    runOllama.disabled = running;
  }
  const runWebui = $("ai-run-webui");
  if (runWebui) {
    const running = Boolean(ai.openWebui && ai.openWebui.state === "running");
    const booting = Boolean(ai.openWebui && ai.openWebui.starting);
    runWebui.textContent = booting ? "Open WebUI is starting…" : (running ? "Open WebUI is running" : "Run Open WebUI");
    runWebui.disabled = running;
    if (booting) armWebuiWait();
  }
  if (payload.aiChat) {
    aiChatBusy = false;
    const send = $("ai-chat-send");
    if (send) send.disabled = false;
    const chatStatus = $("ai-chat-status");
    if (payload.ok === false) {
      if (chatStatus) chatStatus.textContent = payload.error || "The model did not answer.";
    } else if (payload.aiReply && payload.aiReply.text) {
      if (chatStatus) chatStatus.textContent = "";
      const where = payload.aiReply.where ? ` (${payload.aiReply.where})` : "";
      appendAiChat("model", `${payload.aiReply.model || "Model"}${where}: ${payload.aiReply.text}`);
    }
  }
  const library = $("ai-library-link");
  if (library) library.setAttribute("href", (ai.libraryUrl || "https://ollama.com/library").trim());
  maybeToast(payload);
  if (payload.ok !== false) {
    if (status && payload.notice) status.textContent = "";
    if (error && !ai.modelsError) error.textContent = "";
  }
  const pull = payload.aiPull;
  if (Object.prototype.hasOwnProperty.call(payload, "aiPull")) {
    const active = payload.ok !== false && pull && pull.status && !payload.notice;
    setProgress("ai-pull-bar", "ai-pull-bar-fill", "ai-pull-progress", active ? pull : null);
  }
  // Container refreshes and pull ticks do not re-read Ollama. Replacing the
  // catalog or the installed list from those payloads clears DeepSeek after
  // a download that already finished.
  if (!ai.modelsListed) return;
  paintAiChatModels(ai);
  paintAiCatalog(ai);
  const models = Array.isArray(ai.models) ? ai.models : [];
  const empty = $("ai-models-empty");
  const list = $("ai-model-list");
  const installedBlurb = $("ai-group-installed-blurb");
  if (installedBlurb) {
    const ollamaState = ai.ollama && ai.ollama.state;
    if (ollamaState !== "running") installedBlurb.textContent = "Ollama is not running.";
    else if (ai.modelsError) installedBlurb.textContent = "The model list did not load.";
    else if (models.length === 1) installedBlurb.textContent = "1 model downloaded.";
    else if (models.length) installedBlurb.textContent = `${models.length} models downloaded.`;
    else installedBlurb.textContent = "Nothing downloaded yet.";
  }
  if (empty) {
    const ollamaState = ai.ollama && ai.ollama.state;
    const waiting = ollamaState !== "running";
    empty.hidden = models.length > 0 && !waiting && !ai.modelsError;
    empty.classList.remove("is-loading");
    empty.classList.toggle("is-error", Boolean(ai.modelsError) && waiting === false);
    if (waiting) empty.textContent = "Ollama is not running yet, so installed models cannot be listed. Press Run Ollama above. It will also appear in Containers and Images.";
    else if (ai.modelsError) empty.textContent = ai.modelsError;
    else empty.textContent = "No models installed yet. Press Pull on a model in the library, or type a name from ollama.com/library.";
  }
  if (list) {
    list.replaceChildren();
    for (const item of models) {
      if (!item || !item.name) continue;
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.className = "media-name";
      name.textContent = item.name;
      const meta = document.createElement("span");
      meta.className = "media-size";
      const fit = item.fit === "fits" ? "fits GPU" : item.fit === "tight" ? "tight on GPU" : item.fit === "over" ? "needs more VRAM" : "CPU";
      meta.textContent = [item.sizeLabel, item.parameter, fit].filter(Boolean).join(" · ");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "tiny";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => {
        if (!window.confirm(`Delete model ${item.name}? This removes the downloaded files.`)) return;
        desktopCommand(`containers:ai-delete:${item.name}`);
      });
      li.append(name, meta, remove);
      list.append(li);
    }
  }
}

function bindLocalAi() {
  const bindAiRun = (id, kind) => {
    const button = $(id);
    if (!button) return;
    button.addEventListener("click", () => {
      const status = $("ai-status");
      if (status) status.textContent = kind === "hog-ollama" ? "Starting Ollama…" : "Starting Open WebUI…";
      runAiPreset(kind);
    });
  };
  bindAiRun("ai-run-ollama", "hog-ollama");
  bindAiRun("ai-run-webui", "hog-open-webui");
  const shareTailnet = $("ai-tailnet-share");
  if (shareTailnet) {
    shareTailnet.addEventListener("click", () => {
      const status = $("ai-status");
      if (status) status.textContent = "Sharing the API on your tailnet…";
      desktopCommand("containers:ai-tailnet-share");
    });
  }
  const stopTailnet = $("ai-tailnet-stop");
  if (stopTailnet) {
    stopTailnet.addEventListener("click", () => {
      const status = $("ai-status");
      if (status) status.textContent = "Stopping tailnet sharing…";
      desktopCommand("containers:ai-tailnet-stop");
    });
  }
  const copyTailnet = $("ai-tailnet-copy");
  if (copyTailnet) {
    copyTailnet.addEventListener("click", async () => {
      const url = copyTailnet.dataset.url || "";
      if (!url.startsWith("http://100.")) return;
      try {
        await navigator.clipboard.writeText(url);
        copyTailnet.textContent = "Copied";
        setTimeout(() => { copyTailnet.textContent = "Copy API address"; }, 1200);
      } catch {
        copyTailnet.textContent = url;
      }
    });
  }
  const ask = $("ai-chat-send");
  if (ask) {
    ask.addEventListener("click", () => {
      if (aiChatBusy) return;
      const model = ($("ai-chat-model")?.value || "").trim().toLowerCase();
      const prompt = ($("ai-chat-input")?.value || "").trim();
      const host = ($("ai-chat-host")?.value || "").trim();
      const chatStatus = $("ai-chat-status");
      if (!MODEL_NAME_RE.test(model) || model.length > 80 || model.includes("..")) {
        if (chatStatus) chatStatus.textContent = "Use a model name like qwen2.5-coder:14b.";
        return;
      }
      if (!prompt || prompt.length > 4000) {
        if (chatStatus) chatStatus.textContent = "Write a question of 4000 characters or less.";
        return;
      }
      aiChatBusy = true;
      ask.disabled = true;
      if (chatStatus) chatStatus.textContent = host ? "Asking that computer…" : "Asking…";
      appendAiChat("user", prompt);
      const input = $("ai-chat-input");
      if (input) input.value = "";
      desktopCommand(`containers:ai-chat:${JSON.stringify({ model, prompt, host })}`);
    });
  }
  const openWebui = $("ai-open-webui");
  if (openWebui) {
    openWebui.addEventListener("click", () => {
      const url = openWebui.dataset.url || "";
      if (!url.startsWith("http://127.0.0.1:")) return;
      createTab();
      openUrl(url);
    });
  }
  const copyWebui = $("ai-copy-webui");
  if (copyWebui) {
    copyWebui.addEventListener("click", async () => {
      const url = copyWebui.dataset.url || "";
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        copyWebui.textContent = "Copied";
        setTimeout(() => { copyWebui.textContent = "Copy phone address"; }, 1200);
      } catch {
        copyWebui.textContent = url;
      }
    });
  }
  const pullForm = $("ai-pull-form");
  if (pullForm) {
    pullForm.addEventListener("submit", (event) => {
      event.preventDefault();
      startAiPull(($("ai-pull-name")?.value || "").trim().toLowerCase());
    });
  }
  const libraryLink = $("ai-library-link");
  if (libraryLink) {
    libraryLink.addEventListener("click", (event) => {
      event.preventDefault();
      openOllamaLibrary(libraryLink.getAttribute("href") || "https://ollama.com/library");
    });
  }
  const bindEditorDownload = (id) => {
    const link = $(id);
    if (!link) return;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openVscodeDownload(link.getAttribute("href") || "https://code.visualstudio.com/");
    });
  };
  bindEditorDownload("ai-editor-get");
  bindEditorDownload("ai-editor-download-link");
  const editorMenuBtn = $("ai-editor-menu-btn");
  const editorMenu = $("ai-editor-menu");
  if (editorMenuBtn && editorMenu) {
    editorMenuBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = editorMenu.hidden;
      closeKebabs();
      editorMenu.hidden = !willOpen;
      editorMenuBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
  }
  const editorDownload = $("ai-editor-download");
  if (editorDownload) {
    editorDownload.addEventListener("click", () => {
      closeKebabs();
      openVscodeDownload(($("ai-editor-download-link")?.getAttribute("href")) || "https://code.visualstudio.com/");
    });
  }
  const startEditorInstall = () => {
    const install = $("ai-editor-install");
    if (install) {
      install.disabled = true;
      install.textContent = "Installing Continue…";
    }
    desktopCommand("containers:ai-editor-install");
  };
  const editorInstall = $("ai-editor-install");
  if (editorInstall) editorInstall.addEventListener("click", startEditorInstall);
  const editorReinstall = $("ai-editor-reinstall");
  if (editorReinstall) {
    editorReinstall.addEventListener("click", () => {
      closeKebabs();
      startEditorInstall();
    });
  }
  const editorConnect = $("ai-editor-connect");
  if (editorConnect) {
    editorConnect.addEventListener("click", () => {
      editorConnect.disabled = true;
      desktopCommand("containers:ai-editor-connect");
    });
  }
  const editorPull = $("ai-editor-pull");
  if (editorPull) {
    editorPull.addEventListener("click", () => {
      editorPull.disabled = true;
      desktopCommand("containers:ai-editor-pull");
    });
  }
  const codeModel = $("ai-code-model");
  if (codeModel) codeModel.addEventListener("change", () => { codeModel.dataset.dirty = "1"; });
  const codeFolder = $("ai-code-folder");
  const sendCodeFolder = () => {
    if (!codeFolder) return;
    const value = codeFolder.value.trim();
    if (!value || /[\n\r\0]/.test(value)) return;
    codeFolder.dataset.dirty = "";
    desktopCommand(`containers:ai-code-folder:${value}`);
  };
  if (codeFolder) {
    codeFolder.addEventListener("input", () => { codeFolder.dataset.dirty = "1"; });
    codeFolder.addEventListener("change", sendCodeFolder);
    codeFolder.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        sendCodeFolder();
      }
    });
  }
  const codeBrowse = $("ai-code-browse");
  if (codeBrowse) {
    codeBrowse.addEventListener("click", () => {
      const current = (codeFolder && codeFolder.value.trim()) || "";
      if (codeFolder) codeFolder.dataset.dirty = "";
      desktopCommand(`containers:ai-code-pick:${/[\n\r\0]/.test(current) ? "" : current}`);
    });
  }
  const codeStart = $("ai-code-start");
  if (codeStart) {
    codeStart.addEventListener("click", () => {
      const command = codeChatStartCommand(codeModel ? codeModel.value : "", codeFolder ? codeFolder.value : "");
      const error = $("ai-error");
      if (!command) {
        if (error) error.textContent = "Pick a model and a project folder inside your home folder first.";
        return;
      }
      codeChatBusy = true;
      codeStart.disabled = true;
      codeStart.textContent = "Starting…";
      if (codeModel) codeModel.dataset.dirty = "";
      if (codeFolder) codeFolder.dataset.dirty = "";
      const status = $("ai-status");
      if (status) status.textContent = "Starting Code chat. The first start downloads the Aider image, which takes a while.";
      desktopCommand(command);
    });
  }
  const codeStop = $("ai-code-stop");
  if (codeStop) {
    codeStop.addEventListener("click", () => {
      codeStop.disabled = true;
      desktopCommand("containers:ai-code-stop");
    });
  }
  const codeOpen = $("ai-code-open");
  if (codeOpen) {
    codeOpen.addEventListener("click", () => {
      const url = codeChatUrl(codeOpen.dataset.url || "");
      if (!url) return;
      createTab();
      openUrl(url);
    });
  }
}

const SERVICE_LINK_KINDS = ["local", "lan", "tailnet"];

function serviceLinkHostOk(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (host === "127.0.0.1") return true;
  const parts = host.split(".");
  if (parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) {
    const [a, b] = parts.map(Number);
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  return /^[a-z0-9](?:[a-z0-9-]{0,62})(?:\.[a-z0-9](?:[a-z0-9-]{0,62}))*\.ts\.net$/.test(host);
}

function serviceLinkUrl(raw) {
  let parsed;
  try {
    parsed = new URL(String(raw || ""));
  } catch {
    return "";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return "";
  if (parsed.pathname && parsed.pathname !== "/") return "";
  if (!parsed.port) return "";
  if (!serviceLinkHostOk(parsed.hostname)) return "";
  return `${parsed.protocol}//${parsed.hostname}:${parsed.port}/`;
}

function serviceLinksFor(item) {
  const rows = item && Array.isArray(item.links) ? item.links : [];
  const seen = new Set();
  const out = [];
  for (const link of rows) {
    if (!link || typeof link !== "object") continue;
    const url = serviceLinkUrl(link.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const kind = SERVICE_LINK_KINDS.includes(link.kind) ? link.kind : "local";
    const fallback = kind === "local" ? "This computer" : kind === "lan" ? "Home network" : "Tailnet";
    const label = typeof link.label === "string" && link.label.trim() ? link.label.trim().slice(0, 40) : fallback;
    out.push({ kind, label, url, text: url.replace(/^https?:\/\//, "").replace(/\/$/, "") });
  }
  return out;
}

function openServiceLink(raw) {
  const url = serviceLinkUrl(raw);
  if (!url) return;
  if (typeof createTab === "function") createTab();
  if (typeof openUrl === "function") openUrl(url);
}

async function copyServiceLink(button, url) {
  const text = String(url || "").replace(/\/$/, "");
  if (!text) return;
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Copy failed";
  }
  setTimeout(() => { button.textContent = label; }, 1200);
}

function renderServiceLinks(links, name) {
  const host = document.createElement("div");
  host.className = "service-links";
  host.setAttribute("role", "group");
  host.setAttribute("aria-label", `Addresses for ${name || "this container"}`);
  for (const link of links) {
    const row = document.createElement("div");
    row.className = "service-link-row";
    const pill = statusPill(link.label, link.kind === "tailnet" ? "tailnet" : (link.kind === "lan" ? "lan" : "running"));
    const anchor = document.createElement("a");
    anchor.className = "service-link";
    anchor.href = link.url;
    anchor.textContent = link.text;
    anchor.title = `Open ${link.text} in a new tab`;
    anchor.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openServiceLink(link.url);
    });
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "tiny service-link-copy";
    copy.textContent = "Copy";
    copy.setAttribute("aria-label", `Copy ${link.text}`);
    copy.addEventListener("click", (event) => {
      event.stopPropagation();
      copyServiceLink(copy, link.url);
    });
    row.append(pill, anchor, copy);
    host.append(row);
  }
  return host;
}

function paintJellyfinLinks(items) {
  const host = $("jellyfin-links");
  if (!host || !Array.isArray(items)) return;
  const jellyfin = items.find((item) => item && item.name === "jellyfin");
  const links = jellyfin && jellyfin.state === "running" && !jellyfin.reason ? serviceLinksFor(jellyfin) : [];
  host.replaceChildren();
  host.hidden = !links.length;
  if (links.length) host.append(...renderServiceLinks(links, "Jellyfin").children);
}


let bzBusy = false;
let bzDirty = false;
let bzRunning = false;

const BZ_FIELDS = ["bz-pool", "bz-wallet", "bz-worker", "bz-threads", "bz-memory", "bz-oc-core", "bz-oc-memory", "bz-oc-offset"];

function bzField(id) {
  return ($(id) && $(id).value.trim()) || "";
}

function canonicalBzPool(raw) {
  const text = String(raw || "").trim();
  const match = /^stratum\+tcp:\/\/(\[[0-9a-f:]+\]|[A-Za-z0-9.-]+):(\d+)$/i.exec(text);
  if (!match) return "";
  const port = Number(match[2]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return "";
  let host = match[1].toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  const parts = host.split(".");
  const ipv4 = parts.length === 4 && parts.every((part) => /^\d+$/.test(part) && Number(part) <= 255);
  const tailnet4 = ipv4 && Number(parts[0]) === 100 && Number(parts[1]) >= 64 && Number(parts[1]) <= 127;
  const magic = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(host);
  const tailnet6 = host.startsWith("fd7a:115c:a1e0:");
  if (host !== "127.0.0.1" && !tailnet4 && !magic && !tailnet6) return "";
  const literal = host.includes(":") ? `[${host}]` : host;
  return `stratum+tcp://${literal}:${port}`;
}

function bzOptionalInt(value, low, high) {
  if (!value) return "";
  if (!/^-?\d+$/.test(value)) return null;
  const number = Number(value);
  if (number === 0) return "";
  if (!Number.isInteger(number) || number < low || number > high) return null;
  return String(number);
}

function readBzminerForm() {
  const pool = canonicalBzPool(bzField("bz-pool"));
  if (!pool) return { error: "Use this computer's mining port, or a Tailscale stratum address." };
  const wallet = bzField("bz-wallet").toLowerCase();
  if (!/^[0-9a-f]{48}$/.test(wallet)) return { error: "A Warthog address is 48 hex characters." };
  const worker = bzField("bz-worker") || "rig1";
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(worker)) return { error: "Use a worker name of letters, digits, - or _." };
  const cpuThreads = bzOptionalInt(bzField("bz-threads"), 1, 256);
  if (cpuThreads == null) return { error: "CPU threads needs a number from 1 to 256." };
  const memoryGb = bzOptionalInt(bzField("bz-memory"), 6, 64);
  if (!memoryGb) return { error: "Memory needs a number from 6 to 64." };
  const ocCore = bzOptionalInt(bzField("bz-oc-core"), 1, 5000);
  if (ocCore == null) return { error: "Core lock needs a number from 1 to 5000." };
  const ocMemory = bzOptionalInt(bzField("bz-oc-memory"), 1, 20000);
  if (ocMemory == null) return { error: "Memory lock needs a number from 1 to 20000." };
  const ocOffset = bzOptionalInt(bzField("bz-oc-offset"), -2000, 2000);
  if (ocOffset == null) return { error: "Core offset needs a number from -2000 to 2000." };
  return { pool, wallet, worker, cpuThreads, memoryGb, ocCore, ocMemory, ocOffset };
}

function openBzminerPanel() {
  const card = $("bzminer-card");
  if (!card) return;
  card.hidden = false;
  showSettingsPage("containers");
  const wallet = $("bz-wallet");
  const mining = $("mining-address");
  if (wallet && !wallet.value.trim() && mining && mining.value.trim()) wallet.value = mining.value.trim();
  card.scrollIntoView({ block: "nearest" });
}

function paintBzminer(payload) {
  const card = $("bzminer-card");
  if (!card || !payload) return;
  const items = Array.isArray(payload.items) ? payload.items : null;
  const item = items && items.find((row) => row && row.name === "bzminer");
  if (item) card.hidden = false;
  if (items) bzRunning = Boolean(item && item.state === "running" && !item.reason);
  const running = bzRunning;
  const start = $("bz-start");
  const stop = $("bz-stop");
  const save = $("bz-save");
  const status = $("bz-status");
  const error = $("bz-error");
  const state = $("bz-state");
  if (bzBusy) {
    const notice = payload.notice || "";
    if (payload.ok === false) {
      bzBusy = false;
      if (error) error.textContent = payload.error || "Hog could not update BzMiner.";
      if (status) status.textContent = "";
    } else if (/^Started BzMiner|^Stopped BzMiner|^BzMiner is|^Saved BzMiner/.test(notice)) {
      bzBusy = false;
      bzDirty = false;
      if (error) error.textContent = "";
      if (status) status.textContent = notice;
    } else if (notice && /bzminer/i.test(notice) && status) {
      status.textContent = notice;
    }
  } else if (status && items) {
    if (payload.notice && /bzminer/i.test(payload.notice)) status.textContent = payload.notice;
    else if (running) status.textContent = "Mining with these settings. Stop to change them.";
    else status.textContent = "Off. Save keeps these settings. Start mining turns the container on.";
  }
  const locked = bzBusy || running;
  for (const id of BZ_FIELDS) {
    const input = $(id);
    if (input) input.disabled = locked;
  }
  if (save) save.disabled = locked;
  if (start) start.disabled = locked;
  if (stop) stop.disabled = bzBusy || !running;
  if (state && (items || !bzBusy)) {
    state.textContent = running ? "Mining" : "Off";
    state.className = running ? "pill is-running" : "pill is-stopped";
  }
  if (items && running) bzDirty = false;
  const saved = payload.bzminer;
  if (!saved || bzDirty || bzBusy) return;
  const set = (id, value) => {
    const input = $(id);
    if (!input || document.activeElement === input) return;
    if (id === "bz-wallet" && !value && input.value) return;
    if (value != null) input.value = String(value);
  };
  set("bz-pool", saved.pool);
  set("bz-wallet", saved.wallet);
  set("bz-worker", saved.worker);
  set("bz-threads", saved.cpuThreads || "");
  set("bz-memory", saved.memoryGb || "8");
  set("bz-oc-core", saved.ocCore || "");
  set("bz-oc-memory", saved.ocMemory || "");
  set("bz-oc-offset", saved.ocOffset || "");
}

function bindBzminerPanel() {
  const form = $("bzminer-form");
  if (!form) return;
  form.addEventListener("input", () => { bzDirty = true; });
  form.addEventListener("submit", (event) => event.preventDefault());
  const save = $("bz-save");
  const start = $("bz-start");
  if (save) save.addEventListener("click", () => submitBzminer(false));
  if (start) start.addEventListener("click", () => submitBzminer(true));
  const stop = $("bz-stop");
  if (stop) {
    stop.addEventListener("click", () => {
      if (bzBusy || stop.disabled) return;
      bzBusy = true;
      const status = $("bz-status");
      const error = $("bz-error");
      if (error) error.textContent = "";
      if (status) status.textContent = "Stopping BzMiner…";
      paintBzminer({});
      desktopCommand("containers:bzminer-stop");
    });
  }
}

async function submitBzminer(startMining) {
  if (bzBusy || bzRunning) return;
  const spec = readBzminerForm();
  const error = $("bz-error");
  const status = $("bz-status");
  if (spec.error) {
    if (error) error.textContent = spec.error;
    return;
  }
  if (error) error.textContent = "";
  bzBusy = true;
  if (status) status.textContent = startMining ? "Turning on the mining port…" : "Saving BzMiner settings…";
  paintBzminer({ bzminer: spec });
  if (!startMining) {
    desktopCommand(`containers:bzminer-save:${JSON.stringify(spec)}`);
    return;
  }
  try {
    const mining = await postMining({ enabled: true, address: spec.wallet });
    paintMining(mining);
    if (!mining.stratumListening) {
      bzBusy = false;
      if (error) error.textContent = mining.error || mining.lastError || "Solo mining is not listening, so BzMiner was not started.";
      if (status) status.textContent = "";
      paintBzminer({ bzminer: spec });
      return;
    }
  } catch (err) {
    bzBusy = false;
    if (error) error.textContent = err instanceof Error ? err.message : String(err);
    if (status) status.textContent = "";
    paintBzminer({ bzminer: spec });
    return;
  }
  if (status) status.textContent = "Starting BzMiner…";
  desktopCommand(`containers:bzminer-start:${JSON.stringify(spec)}`);
}

function renderContainers(payload) {
  const list = $("container-list");
  const error = $("container-error");
  if (!list || !error || !payload) return;
  if (payload.ai) paintAi(payload);
  if (Object.prototype.hasOwnProperty.call(payload, "currentVersion")
      && !Array.isArray(payload.items)
      && !Array.isArray(payload.shares)
      && !Array.isArray(payload.media)) {
    paintUpdate(payload);
    return;
  }
  if (Object.prototype.hasOwnProperty.call(payload, "defaultBrowser")
      && !Array.isArray(payload.items)
      && !Array.isArray(payload.shares)
      && !Array.isArray(payload.media)) {
    paintDefaultBrowser(payload);
    return;
  }
  if (payload.dockerInstallLive || payload.jellyfinGpuInstallLive) {
    if (payload.dockerInstallLive) paintDocker(payload);
    if (payload.jellyfinGpuInstallLive) paintJellyfinGpu(payload);
    return;
  }
  paintDocker(payload);
  paintDefaultBrowser(payload);
  paintJellyfinGpu(payload);
  paintBzminer(payload);
  if (Array.isArray(payload.items)) {
    lastContainerItems = payload.items;
    paintJellyfinLinks(payload.items);
  }
  paintNetworks(payload);
  launchBusy(false);
  maybeToast(payload);
  if (payload.imagePull && payload.imagePull.status) {
    setProgress("image-pull-bar", "image-pull-bar-fill", "image-pull-progress", payload.imagePull);
  } else if (payload.ok === true || !payload.imagePull) {
    setProgress("image-pull-bar", "image-pull-bar-fill", "image-pull-progress", null);
  }
  error.textContent = payload.ok === false ? (payload.error || "") : "";
  if (payload.notice && payload.ok !== false) {
    const status = $("container-status");
    if (status) status.textContent = payload.notice;
  }
  if (typeof payload.wireguard === "boolean") wireguardModule = payload.wireguard;
  const loadModule = $("load-wireguard");
  if (loadModule) delete loadModule.dataset.busy;
  for (const id of ["endpoint-lan", "endpoint-public", "tailscale-up", "share-publish", "share-enable"]) {
    const button = $(id);
    if (!button) continue;
    delete button.dataset.busy;
    if (id === "share-publish" || id === "share-enable") button.disabled = false;
  }
  paintWireguardSetup();
  paintEndpointChoice(payload.items);
  paintTailscaleSetup(payload);
  paintJellyfinPhone(payload);
  paintMedia(payload);
  paintShares(payload);
  const status = $("container-status");
  if (status && (payload.notice || payload.error)) status.textContent = payload.notice || "";
  if (payload.command && $("container-command")) {
    $("container-command").value = payload.command;
    syncLaunchButtons();
  }
  const logs = $("container-logs");
  if (payload.logs != null) {
    logs.hidden = false;
    logs.textContent = payload.logs.trim() || "No logs.";
  }
  if (payload.qr != null) paintQr(payload.qr);
  document.querySelectorAll("[data-launch]").forEach((button) => {
    button.disabled = false;
  });
  if (!Array.isArray(payload.items)) return;
  const items = payload.items.filter((item) => item && item.name);
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("li");
    const note = document.createElement("p");
    note.className = "empty-state";
    note.textContent = "No containers yet. Open Images to run Jellyfin, Tailscale, BzMiner, or another image.";
    empty.append(note);
    list.append(empty);
    return;
  }
  for (const item of items) {
    const li = document.createElement("li");
    const wrap = document.createElement("div");
    wrap.className = "container-row";
    const line = document.createElement("div");
    line.className = "menu-row";
    const title = document.createElement("span");
    title.textContent = item.name;
    const pills = document.createElement("div");
    pills.className = "status-pills";
    const running = item.state === "running";
    const missing = item.state === "missing";
    const stateLabel = item.name === "bzminer" && running ? "Mining" : (running ? "Running" : (missing ? "Not created" : (item.state || "unknown")));
    pills.append(statusPill(stateLabel, running ? "running" : (missing ? "missing" : "stopped")));
    const runtimeLabel = item.runtime === "engine" ? "Engine" : "Desktop";
    pills.append(statusPill(runtimeLabel, item.runtime === "engine" ? "engine" : "desktop"));
    if (item.name === "jellyfin" && running) pills.append(statusPill("Tailnet", "tailnet"));
    if (item.image) {
      const image = statusPill(item.image);
      image.title = item.image;
      pills.append(image);
    }
    line.append(title, pills);
    if (item.reason) {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = item.reason;
      line.append(note);
    }
    if (item.name === "bzminer") {
      line.classList.add("is-share");
      line.tabIndex = 0;
      line.setAttribute("role", "button");
      line.title = "Settings while it is off. On means mining.";
      line.addEventListener("click", () => openBzminerPanel());
      line.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        openBzminerPanel();
      });
    }
    if (item.name === "jellyfin" && running && !item.reason) {
      line.classList.add("is-share");
      line.tabIndex = 0;
      line.setAttribute("role", "button");
      line.title = "Tailscale IP. Use it as the hostname in the Jellyfin app.";
      line.addEventListener("click", () => openJellyfinConnect());
      line.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        openJellyfinConnect();
      });
    }
    if (item.name === "tailscale" && running && !item.reason) {
      line.classList.add("is-share");
      line.tabIndex = 0;
      line.setAttribute("role", "button");
      line.title = "Tailscale IP, sign in, and phone folders";
      line.addEventListener("click", () => openTailscaleShares());
      line.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        openTailscaleShares();
      });
    }
    const kebab = document.createElement("button");
    kebab.type = "button";
    kebab.className = "kebab";
    kebab.setAttribute("aria-haspopup", "menu");
    kebab.setAttribute("aria-expanded", "false");
    kebab.setAttribute("aria-label", `Actions for ${item.name}`);
    kebab.textContent = "⋯";
    const menu = document.createElement("div");
    menu.className = "kebab-menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    kebab.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = menu.hidden;
      closeKebabs();
      menu.hidden = !willOpen;
      kebab.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    const actions = [[item.name === "bzminer" ? "Settings" : "Command", "command"]];
    if (item.name === "bzminer") {
      if (running && !item.reason) actions.push(["Stop", "bzminer-stop"]);
      actions.push(["Logs", "logs"]);
      if (!running) actions.push(["Remove", "remove"]);
    } else {
      const other = item.runtime === "engine" ? "desktop" : "engine";
      const otherLabel = other === "engine" ? "Move to Engine" : "Move to Desktop";
      if (runtimeOk(other) && item.name !== "bzminer") actions.push([otherLabel, "runtime"]);
      if (running && !item.reason) actions.push(["SSH", "shell"], ["Save image", "commit"], ["Restart", "restart"]);
      actions.push(...(running
        ? [["Stop", "stop"], ["Logs", "logs"]]
        : [["Start", "start"], ["Logs", "logs"], ["Remove", "remove"]]));
      if (running) actions.push(["Recreate", "recreate-prompt"]);
    }
    for (const [label, action] of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.textContent = label;
      if (action === "remove") button.classList.add("is-danger");
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        closeKebabs();
        if (action === "command") {
          if (item.name === "bzminer") {
            openBzminerPanel();
            return;
          }
          const image = item.image && /^[A-Za-z0-9][A-Za-z0-9_.:/@-]{0,200}$/.test(item.image) && !item.image.includes("..")
            ? item.image
            : "ubuntu:24.04";
          const extra = {};
          if (item.name === "tailscale") {
            extra.vpn = true;
            extra.command = [];
            extra.runtime = item.runtime === "engine" ? "engine" : "desktop";
            extra.network = extra.runtime === "engine" ? "host" : "hog-tailscale";
            extra.env = ["TS_HOSTNAME=hog", "TS_USERSPACE=false", "TS_AUTH_ONCE=true", "TS_STATE_DIR=/var/lib/tailscale", "TS_EXTRA_ARGS=--advertise-exit-node", "TS_BOOT_TIMEOUT=10m", "TS_DEBUG_FIREWALL_MODE=nftables"];
            if (extra.runtime !== "engine") {
              extra.sysctls = ["net.ipv4.ip_forward=1", "net.ipv4.conf.all.src_valid_mark=1", "net.ipv6.conf.all.forwarding=1"];
            }
          } else if (item.name === "hog-ollama" || item.name === "hog-open-webui") {
            extra.command = [];
            extra.runtime = item.runtime === "engine" ? "engine" : "desktop";
            extra.network = "hog-ai";
            extra.ports = item.name === "hog-ollama"
              ? [{ bind: "127.0.0.1", host: "11434", dest: "11434", proto: "tcp" }]
              : [{ bind: "127.0.0.1", host: "3000", dest: "8080", proto: "tcp" }];
            if (item.name === "hog-open-webui") extra.env = ["OLLAMA_BASE_URL=http://hog-ollama:11434"];
          } else if (item.runtime) {
            extra.runtime = item.runtime;
          }
          const advanced = $("container-advanced");
          if (advanced) advanced.open = true;
          fillLaunch(item.name, image, `Command for ${item.name}. Add a port, then Recreate. Docker cannot add a port in place.`, extra);
          showSettingsPage("containers");
          $("container-command")?.focus();
          return;
        }
        if (action === "runtime") {
          const target = item.runtime === "engine" ? "desktop" : "engine";
          const label = target === "engine" ? "Docker Engine" : "Docker Desktop";
          const ok = window.confirm(`Move ${item.name} to ${label}? Hog stops and removes it on the current runtime, then starts it again on ${label}. Login, libraries, and other files kept in that runtime's Docker volumes do not carry over.`);
          if (!ok) return;
          $("container-status").textContent = `Moving ${item.name} to ${label}…`;
          desktopCommand(`containers:runtime-set:${item.name}:${target}`);
          return;
        }
        if (action === "recreate-prompt") {
          const advanced = $("container-advanced");
          if (advanced) advanced.open = true;
          showSettingsPage("containers");
          $("container-status").textContent = `Use Recreate in Advanced to replace ${item.name}.`;
          return;
        }
        if (action === "bzminer-stop") {
          if (bzBusy) return;
          bzBusy = true;
          const bzStatus = $("bz-status");
          const bzError = $("bz-error");
          if (bzError) bzError.textContent = "";
          if (bzStatus) bzStatus.textContent = "Stopping BzMiner…";
          paintBzminer({});
          desktopCommand("containers:bzminer-stop");
          return;
        }
        if (action === "shell") beginShell(item.name);
        else if (action === "remove" && !window.confirm(`Remove ${item.name}? This deletes that container.`)) return;
        else if (action === "logs") {
          const advanced = $("container-advanced");
          if (advanced) advanced.open = true;
          desktopCommand(`containers:logs:${item.name}`);
        } else {
          if (action === "commit") error.textContent = `Saving ${item.name}:local…`;
          if (action === "remove") error.textContent = `Removing ${item.name}…`;
          desktopCommand(`containers:${action}:${item.name}`);
        }
      });
      menu.append(button);
    }
    wrap.append(line, kebab);
    const links = running && !item.reason ? serviceLinksFor(item) : [];
    if (links.length) li.append(wrap, renderServiceLinks(links, item.name), menu);
    else li.append(wrap, menu);
    list.append(li);
  }

  if (payload.shell) connectShell(payload.shell);
  if (payload.commit) noteCommit(payload.commit);
}
window.__hogContainers = renderContainers;
window.__hogUpdate = paintUpdate;

function syncNetworkActions() {
  const chain = selectedChain();
  const defi = chain === "defi";
  const routeSwap = defi || chain === "ethereum" || chain === "bitcoin" || chain === "hemi" || chain === "solana";
  document.querySelectorAll("[data-defi-only]").forEach((node) => {
    node.hidden = !defi;
  });
  document.querySelectorAll("[data-mainnet-only]").forEach((node) => {
    node.hidden = chain !== "mainnet";
  });
  $("go-receive").hidden = defi;
  $("go-swap").hidden = !routeSwap;
  $("trade-swap").hidden = !routeSwap;
  const swapNote = $("trade-swap-note");
  if (swapNote) swapNote.textContent = defi ? "Market and limit orders" : "Swap, bridge and cross-chain routes";
  $("home-actions").classList.toggle("is-quad", defi);
  $("trade-aave").hidden = chain === "bitcoin" || chain === "solana";
}

function renderDisplayPicks() {
  const current = localStorage.getItem(DISPLAY_KEY) || "full";
  document.querySelectorAll("[data-display]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.display === current);
  });
}

function paintLockLeft() {
  const el = $("lock-left");
  if (!el) return;
  const minutes = lockMinutes();
  if (!session || !minutes || !lockDeadline) {
    el.hidden = true;
    return;
  }
  const total = Math.max(0, Math.ceil((lockDeadline - Date.now()) / 1000));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  el.hidden = false;
  el.textContent = `Locks in ${mins}:${String(secs).padStart(2, "0")}`;
}

function scheduleLock() {
  clearTimeout(lockTimer);
  const minutes = lockMinutes();
  if (!session || !minutes) {
    lockDeadline = 0;
    paintLockLeft();
    return;
  }
  lockDeadline = Date.now() + minutes * 60_000;
  lockTimer = setTimeout(() => lockWallet(), minutes * 60_000);
  paintLockLeft();
}

function lockWallet() {
  dropSession();
  finishDapp(false);
  showSetup();
}

const SIDE_COPY = "The toolbar icon opens a panel docked on the side of the browser. The Nano connects there.";
const DROP_COPY = "The toolbar icon opens the small menu. Hog keeps the wallet in this side panel.";

function hideSetupForms() {
  for (const id of ["create-name-form", "create-form", "import-form", "phrase-form", "file-form", "unlock-form", "restore-menu"]) {
    $(id).hidden = true;
  }
  $("restore-limit").hidden = true;
}

function showHub() {
  pendingAccount = null;
  $("new-key").value = "";
  $("hub").hidden = false;
  $("setup-steps").hidden = true;
  hideSetupForms();
  const locked = Boolean(savedRecord());
  $("hub-title").textContent = locked ? "Welcome back" : "Get started";
  $("hub-hint").textContent = locked
    ? "Unlock with a passkey or the password."
    : "Create a wallet with a 12-word phrase, locked by a password in this window. You can add a passkey after it is open.";
  const meta = $("hub-unlock-meta");
  if (meta) meta.textContent = passkeyRecord() ? "Password or passkey" : "Password in this window";
  $("hub-unlock").hidden = !locked;
  $("hub-unlock").classList.toggle("is-primary", locked);
  $("create").classList.toggle("is-primary", !locked);
  $("hub-restore-label").textContent = locked ? "Other restore options" : "I already have a wallet";
  setSetupError("");
}

function showStep(which) {
  $("hub").hidden = true;
  $("setup-steps").hidden = false;
  hideSetupForms();
  const copy = {
    create: ["Create wallet", "Name the wallet. Hog makes a 12-word recovery phrase, the same kind the extension uses. It covers Warthog, Ethereum, Bitcoin, Hemi, and Solana."],
    key: ["Save the phrase", "Write these 12 words down. You can show them again later with the password."],
    restore: ["Restore wallet", "How do you want to restore access?"],
    import: ["Private key", "Paste the 64-character private key."],
    phrase: ["Recovery phrase", "12 or 24 words. This matches the extension account, including Ethereum, Bitcoin, Hemi, and Solana."],
    file: ["Encrypted file", "Choose a warthog_wallet.txt file and enter its password. That password also locks the wallet here."],
    unlock: ["Unlock wallet", "Use the password, or a passkey saved in this window."],
  };
  $("step-title").textContent = copy[which][0];
  $("step-hint").textContent = copy[which][1];
  if (which === "create") $("create-name-form").hidden = false;
  if (which === "key") $("create-form").hidden = false;
  if (which === "restore") $("restore-menu").hidden = false;
  if (which === "import") $("import-form").hidden = false;
  if (which === "phrase") $("phrase-form").hidden = false;
  if (which === "file") $("file-form").hidden = false;
  if (which === "unlock") {
    $("unlock-form").hidden = false;
    paintPasskey();
  }
  setSetupError("");
}

function setWindowCopy(side) {
  $("mode-side").classList.toggle("is-on", side);
  $("mode-dropdown").classList.toggle("is-on", !side);
  $("mode-side").setAttribute("aria-pressed", side ? "true" : "false");
  $("mode-dropdown").setAttribute("aria-pressed", side ? "false" : "true");
  $("hub-window-copy").textContent = side ? SIDE_COPY : DROP_COPY;
}

function showLimit(text) {
  $("restore-limit").hidden = false;
  $("restore-limit").textContent = text;
}

function showSetup() {
  $("panel-setup").hidden = false;
  $("panel-open").hidden = true;
  $("w-nav").hidden = true;
  showWalletPage("home");
  $("w-title").textContent = localStorage.getItem(NAME_KEY) || "Warthog";
  $("w-addr-short").textContent = "Not unlocked";
  $("evm-line").textContent = "";
  drawIdenticon("");
  const record = savedRecord();
  if (record) {
    $("saved-address").textContent = record.address;
    $("w-addr-short").textContent = shortAddress(record.address);
    drawIdenticon(record.address);
  }
  showHub();
}

function showOpen() {
  $("panel-setup").hidden = true;
  $("panel-open").hidden = false;
  $("w-nav").hidden = false;
  $("w-title").textContent = localStorage.getItem(NAME_KEY) || "Warthog";
  $("account-label").textContent = localStorage.getItem(NAME_KEY) || "Account";
  syncNetworkActions();
  paintChain();
  renderBalance();
  showWalletPage("home");
  clearReview();
  scheduleLock();
}

function formatNative(amount, decimals) {
  const text = formatUnits(amount, decimals);
  const places = localStorage.getItem(DISPLAY_KEY) || "full";
  if (places === "full" || !text.includes(".")) return text;
  const [whole, frac] = text.split(".");
  const cut = frac.slice(0, Number(places)).replace(/0+$/, "");
  return cut ? `${whole}.${cut}` : whole;
}

function setRefreshBusy(busy) {
  const button = $("bal-refresh");
  if (!button) return;
  button.disabled = busy;
  $("bal-refresh-mark").textContent = busy ? "…" : "⟳";
  $("bal-refresh-label").textContent = busy ? "Refreshing…" : "Refresh";
}

function holdMark(token) {
  const mark = document.createElement("span");
  mark.className = "net-mark";
  mark.setAttribute("aria-hidden", "true");
  if (token.letter) {
    mark.classList.add("is-letter");
    mark.style.background = token.color;
    mark.textContent = token.letter;
  } else {
    mark.dataset.mark = token.mark || "wart";
  }
  return mark;
}

function holdRow(token, amountText) {
  const row = document.createElement("div");
  row.className = "hold-row";
  const id = document.createElement("div");
  id.className = "hold-id";
  const copy = document.createElement("div");
  const sym = document.createElement("p");
  sym.className = "hold-sym";
  sym.textContent = token.symbol;
  copy.append(sym);
  if (token.name && token.name !== token.symbol) {
    const sub = document.createElement("p");
    sub.className = "hold-sub";
    sub.textContent = token.name;
    copy.append(sub);
  }
  id.append(holdMark(token), copy);
  const amt = document.createElement("p");
  amt.className = "hold-amt";
  amt.textContent = amountText;
  row.append(id, amt);
  return row;
}

function showHolding(token, amount, known) {
  if (token.native) return true;
  if (!known) return false;
  return amount == null || amount !== 0n;
}

function holdingAmountText(row, loading) {
  if (row.amount == null) return loading ? "…" : "—";
  return formatNative(row.amount, row.decimals);
}

function formatUsd(value) {
  if (!(value > 0)) return "";
  const digits = value >= 0.01 ? 2 : 6;
  return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

function renderBalance() {
  const body = $("bal-body");
  if (!body) return;
  const chain = selectedChain();
  body.replaceChildren();
  if (isWartChain(chain)) {
    const fresh = balance && balance.kind === "wart" && balance.chain === chain;
    body.append(holdRow({ symbol: "WART", mark: "wart" }, fresh ? formatE8(balance.available) : "—"));
    if (fresh && (balance.locked > 0n || balance.mempool > 0n)) {
      const meta = document.createElement("p");
      meta.className = "hold-meta";
      const parts = [];
      if (balance.locked > 0n) parts.push(["Locked", formatE8(balance.locked)]);
      if (balance.mempool > 0n) parts.push(["Pending", formatE8(balance.mempool)]);
      parts.push(["Total", formatE8(balance.total)]);
      parts.forEach((part, index) => {
        if (index) meta.append(" · ");
        meta.append(`${part[0]} `);
        const span = document.createElement("span");
        span.textContent = part[1];
        meta.append(span);
      });
      body.append(meta);
    }
    if (fresh && chain === "mainnet" && wartUsd > 0) {
      const usd = Number(balance.available) / 1e8 * wartUsd;
      const text = formatUsd(usd);
      if (text) {
        const line = document.createElement("p");
        line.className = "hold-usd";
        line.textContent = `≈ ${text} USD`;
        body.append(line);
      }
    }
    return;
  }
  const spec = CHAIN_VIEW[chain];
  const known = Boolean(balance && balance.kind === "native" && balance.chain === chain && !balance.loading);
  const loading = !known;
  const label = document.createElement("div");
  label.className = "hold-label";
  const name = document.createElement("span");
  name.textContent = spec.label;
  label.append(name);
  if (loading) {
    const wait = document.createElement("span");
    wait.className = "hold-wait";
    wait.textContent = "…";
    label.append(wait);
  }
  body.append(label);
  if (known && balance.error) {
    const err = document.createElement("p");
    err.className = "error";
    err.textContent = balance.error;
    body.append(err);
  }
  const catalog = HOLDINGS[chain] || [];
  const rows = known && Array.isArray(balance.rows) && balance.rows.length
    ? balance.rows
    : catalog.filter((token) => token.native).map((token) => ({
      ...token,
      amount: known && balance.amount != null ? balance.amount : null,
    }));
  for (const row of rows) {
    if (!showHolding(row, row.amount, known && !balance.failed)) continue;
    body.append(holdRow(row, holdingAmountText(row, loading)));
  }
}

async function jsonRpc(url, method, params) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await response.json();
  if (!response.ok || body.error || body.result == null) {
    throw new Error(body.error?.message || "The network did not answer.");
  }
  return body.result;
}

async function loadHoldings(chain, address) {
  const tokens = HOLDINGS[chain] || [];
  if (!address && (chain === "ethereum" || chain === "hemi" || chain === "bitcoin" || chain === "solana")) {
    return { failed: false, error: "", rows: tokens.filter((token) => token.native).map((token) => ({ ...token, amount: null })) };
  }
  if (chain === "bitcoin") {
    const read = await readNativeBalance(chain, address);
    return {
      failed: false,
      error: "",
      rows: [{ ...tokens[0], amount: read.missing ? null : read.amount }],
    };
  }
  if (chain === "ethereum" || chain === "hemi") {
    const row = EVM_RPC[chain];
    const live = await jsonRpc(row.url, "eth_chainId", []);
    if (BigInt(live) !== row.chainId) throw new Error("That network did not answer as expected.");
    const rows = await Promise.all(tokens.map(async (token) => {
      try {
        const raw = token.native
          ? BigInt(await jsonRpc(row.url, "eth_getBalance", [address, "latest"]))
          : BigInt(await jsonRpc(row.url, "eth_call", [{
            to: token.address,
            data: `0x70a08231${address.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`,
          }, "latest"]));
        return { ...token, amount: raw };
      } catch {
        return { ...token, amount: null };
      }
    }));
    const failed = rows.every((item) => item.amount == null);
    return { failed, error: failed ? `${CHAIN_VIEW[chain].label} balances unavailable` : "", rows };
  }
  const rows = await Promise.all(tokens.map(async (token) => {
    try {
      if (token.native) {
        const read = await readNativeBalance(chain, address);
        return { ...token, amount: read.missing ? null : read.amount };
      }
      const result = await jsonRpc(SOL_RPC, "getTokenAccountsByOwner", [
        address,
        { mint: token.mint },
        { encoding: "jsonParsed" },
      ]);
      let sum = 0n;
      for (const item of result?.value || []) {
        const raw = item?.account?.data?.parsed?.info?.tokenAmount?.amount;
        if (raw) sum += BigInt(raw);
      }
      return { ...token, amount: sum };
    } catch {
      return { ...token, amount: null };
    }
  }));
  const failed = rows.every((item) => item.amount == null);
  return { failed, error: failed ? `${CHAIN_VIEW[chain].label} balances unavailable` : "", rows };
}

async function refreshWartUsd(gen) {
  if (selectedChain() !== "mainnet") return;
  if (wartUsd > 0 && Date.now() - wartUsdAt < 300_000) {
    if (gen === refreshGen) renderBalance();
    return;
  }
  let price = 0;
  try {
    const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=warthog&vs_currencies=usd");
    const data = await response.json();
    price = Number(data?.warthog?.usd);
  } catch {
    price = 0;
  }
  if (!(price > 0)) {
    try {
      const response = await fetch("https://api.coinpaprika.com/v1/tickers/wart-warthog");
      const data = await response.json();
      price = Number(data?.quotes?.USD?.price);
    } catch {
      price = 0;
    }
  }
  if (!(price > 0) || gen !== refreshGen || selectedChain() !== "mainnet") return;
  wartUsd = price;
  wartUsdAt = Date.now();
  renderBalance();
  paintActivity();
}

async function refreshWallet() {
  if (!session) return;
  const gen = ++refreshGen;
  const chain = selectedChain();
  setRefreshBusy(true);
  setSendError("");
  try {
  noteActivityIdentity();
  if (isWartChain(chain)) historyLoading = true;
  else chainLoading = true;
  paintActivity();
  if (!isWartChain(chain)) {
    const spec = CHAIN_VIEW[chain];
    $("chain-line").textContent = spec.label;
    balance = { kind: "native", chain, loading: true, failed: false, error: "", rows: [] };
    renderBalance();
    try {
      const loaded = await loadHoldings(chain, activeAddress());
        if (gen !== refreshGen) return;
      const native = loaded.rows.find((row) => row.native);
      balance = {
        kind: "native",
        chain,
        loading: false,
        amount: native?.amount ?? null,
        decimals: native?.decimals ?? 18,
        ...loaded,
      };
    } catch (error) {
      if (gen !== refreshGen) return;
      balance = { kind: "native", chain, loading: false, failed: true, error: error.message, amount: null, rows: [] };
      $("chain-line").textContent = error.message;
    }
    renderBalance();
    await loadChainActivity(gen);
    return;
  }
  $("chain-line").textContent = "Reading the chain…";
  try {
    const head = await nodeGet("chain/head");
    const chain = head.chainHead || head;
    $("chain-line").textContent = `${network().label} · height ${chain.height ?? "?"} · pin ${chain.pinHeight ?? "?"}`;
  } catch (error) {
    $("chain-line").textContent = error.message;
  }
  try {
    let data;
    try {
      data = await nodeGet(`account/${session.address}/wart_balance`);
    } catch {
      data = await nodeGet(`account/${session.address}/balance`);
    }
    if (gen !== refreshGen) return;
    balance = { kind: "wart", chain: networkId(), ...breakdownOf(data) };
    renderBalance();
    void refreshWartUsd(gen);
  } catch (error) {
    if (gen !== refreshGen) return;
    balance = { kind: "wart", chain: networkId(), total: 0n, locked: 0n, mempool: 0n, available: 0n };
    renderBalance();
    setSendError(error.message);
  }
  if (gen !== refreshGen) return;
  await loadWartHistory({ append: false, gen });
  if (gen !== refreshGen) return;
  await refreshOrders();
  if (gen !== refreshGen) return;
  await refreshPending();
  } finally {
    if (gen === refreshGen) setRefreshBusy(false);
  }
}

const TX_IN = "#34d399";
const TX_OUT = "#fb7185";
const WART_EXPLORER = "https://explorer.warthog.network";

function clearActivityState() {
  activityFetch += 1;
  activityIdentity = "";
  activityTab = "history";
  chainTab = "transfers";
  historyAll = [];
  historyMode = null;
  historyFilter = "all";
  historyVisible = 7;
  historyError = "";
  historyLoading = false;
  historyOpen = true;
  historyHasMore = false;
  historyNextPage = 2;
  historyFromId = null;
  historyLoadingMore = false;
  historyFilterOpen = false;
  activityDetail = null;
  chainRows = [];
  chainError = "";
  chainLoading = false;
  pendingItems = [];
  orderGroups = [];
  ordersError = "";
  ordersLoading = false;
}

function noteActivityIdentity() {
  const id = `${selectedChain()}|${session?.address || ""}|${activeAddress()}`;
  if (id === activityIdentity) return;
  activityIdentity = id;
  activityTab = "history";
  chainTab = "transfers";
  historyFilter = "all";
  historyVisible = 7;
  historyFilterOpen = false;
  historyAll = [];
  historyMode = null;
  historyError = "";
  historyHasMore = false;
  historyNextPage = 2;
  historyFromId = null;
  chainRows = [];
  chainError = "";
  pendingItems = [];
  orderGroups = [];
  ordersError = "";
}

function abbreviateMiddle(value, tail = 4) {
  const text = String(value || "");
  if (!text) return "N/A";
  const limit = tail === 6 ? 14 : 12;
  if (text.length <= limit) return text;
  return `${text.slice(0, 6)}…${text.slice(-tail)}`;
}

function copyText(text) {
  const value = String(text || "");
  if (!value) return;
  const clipboard = navigator.clipboard;
  if (clipboard?.writeText) {
    clipboard.writeText(value).catch(() => {});
    return;
  }
}

function toneColor(tone) {
  if (tone === "in") return TX_IN;
  if (tone === "out" || tone === "fail") return TX_OUT;
  if (tone === "swap") return "#fdb913";
  return "rgba(255,255,255,0.9)";
}

function wartBadge(type, isReward) {
  const kind = String(type || "").toLowerCase();
  if (isReward || kind === "reward") return { label: "REWARD", bg: "#166534", color: "#86efac" };
  if (kind === "wart_transfer" || kind === "transfer") return { label: "TRANSFER", bg: "#1e3a8a", color: "#93c5fd" };
  if (kind === "token_transfer") return { label: "TOKEN", bg: "#312e81", color: "#a5b4fc" };
  if (kind === "limit_swap") return { label: "LIMIT SWAP", bg: "#581c87", color: "#d8b4fe" };
  if (kind.includes("liquidity")) return { label: kind.replace(/_/g, " ").toUpperCase(), bg: "#134e4b", color: "#5eead4" };
  if (kind === "asset_creation") return { label: "CREATE ASSET", bg: "#854d0e", color: "#fde047" };
  if (kind === "match") return { label: "MATCH", bg: "#701a75", color: "#f0abfc" };
  if (kind === "cancelation" || kind.includes("cancel")) return { label: "CANCEL", bg: "#7f1d1d", color: "#fca5a5" };
  return { label: (type || "TX").replace(/_/g, " ").toUpperCase(), bg: "#3f3f46", color: "#e4e4e7" };
}

function chainBadge(row) {
  if (row.tone === "fail" || row.failed) return { label: "FAILED", bg: "#7f1d1d", color: "#fca5a5" };
  if (/^approved|^cleared/i.test(row.title || "")) return { label: "APPROVE", bg: "#854d0e", color: "#fde047" };
  if (row.tone === "swap") return { label: "SWAP", bg: "#581c87", color: "#d8b4fe" };
  if (row.tone === "in") return { label: "RECEIVED", bg: "#166534", color: "#86efac" };
  if (!row.tone) return { label: "TX", bg: "#3f3f46", color: "#e4e4e7" };
  return { label: "SENT", bg: "#1e3a8a", color: "#93c5fd" };
}

function chainDirection(row) {
  if (row.tone === "fail" || row.failed) return "Failed";
  if (/^approved/i.test(row.title || "")) return "Approved";
  if (/^cleared/i.test(row.title || "")) return "Cleared";
  if (row.tone === "swap") return "Swap";
  if (row.tone === "in") return "Received";
  if (!row.tone) return "Activity";
  return "Sent";
}

function chainWhen(time) {
  const n = Number(time || 0);
  if (!n) return "Pending";
  return new Date(n).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function chainExplorer(chain, address) {
  if (!address) return "";
  if (chain === "ethereum") return `https://etherscan.io/address/${address}`;
  if (chain === "hemi") return `https://explorer.hemi.xyz/address/${address}`;
  if (chain === "bitcoin") return `https://mempool.space/address/${address}`;
  if (chain === "solana") return `https://solscan.io/account/${address}`;
  return "";
}

function txLine(label, value, opts = {}) {
  const line = document.createElement("div");
  line.className = "tx-row";
  const lab = document.createElement("span");
  lab.className = "tx-label";
  lab.textContent = label;
  line.append(lab);
  if (opts.copy) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tx-value tx-link";
    button.dataset.copy = opts.copy;
    button.title = opts.copy;
    button.textContent = opts.display || value;
    line.append(button);
  } else {
    const span = document.createElement("span");
    span.className = opts.muted ? "tx-value tx-muted" : "tx-value";
    if (opts.color) span.style.color = opts.color;
    span.textContent = value;
    line.append(span);
  }
  return line;
}

function badgeSpan(badge) {
  const span = document.createElement("span");
  span.className = "tx-type-badge";
  span.style.background = badge.bg;
  span.style.color = badge.color;
  span.textContent = badge.label;
  return span;
}

function displayedHistory() {
  if (historyMode === "indexer") return historyAll;
  const account = String(session?.address || "").toLowerCase();
  return historyAll.filter((tx) => matchesHistoryFilter(tx, historyFilter, account));
}

function pricedHistory() {
  const price = selectedChain() === "mainnet" && wartUsd > 0 ? wartUsd : 0;
  return displayedHistory().map((item) => {
    const asset = String(item.asset || "WART").toUpperCase();
    if (!(price > 0) || (asset !== "WART" && !item.isReward)) return { ...item, usdAmount: "" };
    const numeric = Math.abs(parseFloat(String(item.amountRaw || item.amount || "0").replace(/[^\d.-]/g, ""))) || 0;
    return { ...item, usdAmount: `$${(numeric * price).toFixed(2)}` };
  });
}

function visibleHistory() {
  return pricedHistory().slice(0, historyVisible);
}

function showWartFee(item) {
  const fee = String(item.fee || "");
  if (!fee || item.isReward || fee === "0" || fee === "0.00000000") return false;
  return true;
}

function feeLabel(item) {
  const fee = String(item.fee || "");
  if (/[A-Za-z]/.test(fee)) return fee;
  return `${fee} WART`;
}

function paintWartCard(item, index, account) {
  const incoming = item.isIncoming != null ? item.isIncoming : item.direction === "in" || Boolean(item.isReward);
  const outgoing = item.direction === "out" || Boolean(!incoming && item.fromAddress && account && item.fromAddress.toLowerCase() === account);
  const color = incoming ? TX_IN : outgoing ? TX_OUT : "rgba(255,255,255,0.9)";
  const dirLabel = item.isReward ? "Reward" : incoming ? "Received" : outgoing ? "Sent" : "Activity";
  const card = document.createElement("div");
  card.className = "tx-card";
  card.dataset.historyIndex = String(index);
  card.role = "button";
  card.tabIndex = 0;
  const head = document.createElement("div");
  head.className = "tx-card-head";
  head.append(badgeSpan(wartBadge(item.type, item.isReward)));
  const hash = document.createElement("button");
  hash.type = "button";
  hash.className = "tx-value tx-link";
  hash.title = item.txHash || "N/A";
  if (item.txHash) hash.dataset.copy = item.txHash;
  hash.textContent = abbreviateMiddle(item.txHash, 6);
  head.append(hash);
  card.append(head);
  if (item.description) {
    const desc = document.createElement("div");
    desc.className = "tx-desc-block";
    desc.textContent = item.description;
    card.append(desc);
  }
  if (item.fromAddress || item.isReward) {
    card.append(txLine("From", item.isReward || !item.fromAddress ? "System / Reward" : abbreviateMiddle(item.fromAddress), {
      copy: item.isReward ? "" : item.fromAddress,
      display: item.isReward || !item.fromAddress ? "System / Reward" : abbreviateMiddle(item.fromAddress),
    }));
  }
  if (item.toAddress && item.type !== "limit_swap") {
    card.append(txLine("To", abbreviateMiddle(item.toAddress), { copy: item.toAddress, display: abbreviateMiddle(item.toAddress) }));
  }
  const amount = document.createElement("div");
  amount.className = "tx-row";
  const amountLabel = document.createElement("span");
  amountLabel.className = "tx-label";
  amountLabel.textContent = "Amount";
  const amountValue = document.createElement("span");
  amountValue.className = "tx-value";
  amountValue.style.color = color;
  amountValue.append(`${item.amountRaw ?? item.amount} `);
  const unit = item.asset || "WART";
  if (item.assetHash && item.assetName && unit === item.assetName) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "tx-asset-chip";
    chip.dataset.copy = item.assetHash;
    chip.title = `Copy asset id: ${item.assetHash}`;
    chip.textContent = unit;
    amountValue.append(chip);
  } else {
    const muted = document.createElement("span");
    muted.className = "tx-muted";
    muted.textContent = unit;
    amountValue.append(muted);
  }
  if (item.amountSecondary) {
    const extra = document.createElement("span");
    extra.className = "tx-muted";
    extra.textContent = ` · ${item.amountSecondary}`;
    amountValue.append(extra);
  }
  amount.append(amountLabel, amountValue);
  card.append(amount);
  if (item.assetHash && item.assetName && unit !== item.assetName) {
    card.append(txLine("Asset", item.assetName, { copy: item.assetHash, display: item.assetName }));
  }
  if (showWartFee(item)) card.append(txLine("Fee", feeLabel(item), { muted: true }));
  card.append(txLine("Direction", dirLabel, { color }));
  const foot = document.createElement("div");
  foot.className = "tx-card-foot";
  for (const text of [
    `Conf: ${item.confirmations ?? "—"}`,
    `H: ${item.height ?? "—"}`,
    item.confirmations === 0 ? "Pending" : (item.date || "N/A"),
  ]) {
    const span = document.createElement("span");
    span.textContent = text;
    if (text === item.date || text === "Pending" || text === "N/A") span.className = "tx-muted";
    foot.append(span);
  }
  card.append(foot);
  if (item.usdAmount && item.usdAmount !== "N/A") card.append(txLine("USD", item.usdAmount, { muted: true }));
  return card;
}

function paintChainCard(row, chainName) {
  const kind = chainBadge(row);
  const color = toneColor(row.tone || (row.failed ? "fail" : ""));
  const card = document.createElement("div");
  card.className = "tx-card";
  if (row.url) {
    card.dataset.chainUrl = row.url;
    card.role = "button";
    card.tabIndex = 0;
  }
  const head = document.createElement("div");
  head.className = "tx-card-head";
  const left = document.createElement("span");
  left.className = "tx-head-left";
  const mark = document.createElement("span");
  mark.className = "tx-mark";
  mark.textContent = String(row.symbol || chainName).slice(0, 4);
  left.append(mark, badgeSpan(kind));
  head.append(left);
  if (row.hash) {
    const hash = document.createElement("button");
    hash.type = "button";
    hash.className = "tx-value tx-link";
    hash.title = row.hash;
    hash.dataset.copy = row.hash;
    hash.textContent = abbreviateMiddle(row.hash, 6);
    head.append(hash);
  } else {
    const title = document.createElement("span");
    title.className = "tx-value tx-muted";
    title.textContent = row.title || "";
    head.append(title);
  }
  card.append(head);
  if (row.from) card.append(txLine("From", abbreviateMiddle(row.from), { copy: row.from, display: abbreviateMiddle(row.from) }));
  if (row.to) card.append(txLine("To", abbreviateMiddle(row.to), { copy: row.to, display: abbreviateMiddle(row.to) }));
  card.append(txLine("Amount", row.amount || "", { color: /^approved|^cleared/i.test(row.title || "") ? "#e4e4e7" : color }));
  if (row.fee) card.append(txLine("Fee", row.fee, { muted: true }));
  card.append(txLine("Direction", chainDirection(row), { color }));
  const foot = document.createElement("div");
  foot.className = "tx-card-foot";
  const height = row.height ? (/^\d+$/.test(String(row.height)) ? `H: ${row.height}` : String(row.height)) : chainName;
  for (const text of [row.status || chainName, height, chainWhen(row.time)]) {
    const span = document.createElement("span");
    span.textContent = text;
    foot.append(span);
  }
  card.append(foot);
  return card;
}

function pendingLabel(type, data) {
  const amount = data?.amount?.str || "?";
  switch (type) {
    case "wartTransfer": return `Send ${amount} WART`;
    case "tokenTransfer": return `Send ${amount} ${data?.asset?.name || "?"}`;
    case "assetCreation": return `Create ${data?.name || "?"}`;
    case "cancelation": return "Cancel Order";
    case "liquidityDeposit": return `Add ${data?.baseAsset?.name || "?"} Liquidity`;
    case "liquidityWithdrawal": return `Remove ${data?.baseAsset?.name || "?"} Liquidity`;
    case "limitSwap": return data?.buy ? "Buy Limit" : "Sell Limit";
    case "reward": return "Block Reward";
    case "match": return "Swap Match";
    default: return type || "Pending";
  }
}

function pendingColors(type) {
  if (type === "wartTransfer" || type === "tokenTransfer") return { bg: "rgba(59,130,246,0.2)", color: "#60a5fa" };
  if (type === "assetCreation") return { bg: "rgba(34,197,94,0.2)", color: "#4ade80" };
  return { bg: "rgba(168,85,247,0.2)", color: "#c084fc" };
}

function pendingMark(type) {
  const marks = {
    wartTransfer: "WART",
    tokenTransfer: "TKN",
    assetCreation: "NEW",
    cancelation: "CXL",
    liquidityDeposit: "LP+",
    liquidityWithdrawal: "LP−",
    limitSwap: "LMT",
    reward: "RWD",
    match: "MAT",
  };
  return marks[type] || "TX";
}

function paintFilters() {
  const body = $("activity-filter-body");
  const toggle = $("activity-filter-toggle");
  if (!body || !toggle) return;
  const filters = historyFilters(networkId() === "defi");
  const current = filters.find((item) => item.id === historyFilter) || filters[0];
  body.hidden = !historyFilterOpen;
  toggle.setAttribute("aria-expanded", historyFilterOpen ? "true" : "false");
  $("activity-filter-chevron").textContent = historyFilterOpen ? "▼" : "▶";
  $("activity-filter-chip").textContent = current.label;
  body.replaceChildren();
  const row = document.createElement("div");
  row.className = "tx-filter-row";
  for (const filter of filters) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `tx-action-btn${filter.id === historyFilter ? " tx-action-btn-active" : ""}`;
    button.dataset.historyFilter = filter.id;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", filter.id === historyFilter ? "true" : "false");
    button.textContent = filter.label;
    row.append(button);
  }
  body.append(row);
}

function paintHistory() {
  const list = $("activity");
  const empty = $("activity-empty");
  const more = $("activity-more");
  const wrap = $("activity-list-wrap");
  if (!list || !empty || !more || !wrap) return;
  const defi = networkId() === "defi";
  const mined = rewardWindowCounts(historyAll);
  $("activity-mined-24").textContent = `24h: ${mined.h24}`;
  $("activity-mined-week").textContent = `Week: ${mined.week}`;
  $("activity-mined-month").textContent = `Month: ${mined.month}`;
  const source = $("activity-source");
  source.hidden = !historyMode;
  source.textContent = historyMode === "indexer" ? "Indexer" : historyMode === "node" ? "Node" : "";
  $("activity-note").textContent = defi
    ? (historyMode === "indexer"
      ? "DeFi testnet — indexer history with rich DEX cards"
      : historyMode === "node"
        ? "DeFi testnet — node history (indexer unavailable)"
        : "DeFi testnet")
    : "Mainnet — WART transfers and block rewards";
  paintFilters();
  const refresh = $("activity-refresh");
  refresh.disabled = historyLoading && !historyLoadingMore;
  refresh.textContent = historyLoading && !historyLoadingMore ? "Refreshing…" : "Refresh";
  const hide = $("activity-hide");
  hide.classList.toggle("tx-action-btn-active", historyOpen);
  hide.textContent = historyOpen ? "Hide Transactions" : "Show Transactions";
  $("activity-error").textContent = historyLoading ? "" : historyError;
  wrap.hidden = !historyOpen;
  const rows = visibleHistory();
  const filtered = displayedHistory();
  list.replaceChildren();
  const filters = historyFilters(defi);
  const label = (filters.find((item) => item.id === historyFilter)?.label || "matching").toLowerCase();
  if (historyLoading && historyAll.length === 0) {
    empty.hidden = false;
    empty.textContent = defi ? "Loading from indexer…" : "Loading transaction history…";
  } else if (!historyLoading && !historyError && filtered.length === 0) {
    empty.hidden = false;
    empty.textContent = historyFilter === "all" ? "No transactions yet" : `No ${label} transactions found.`;
  } else {
    empty.hidden = true;
  }
  const account = String(session?.address || "").toLowerCase();
  rows.forEach((item, index) => list.append(paintWartCard(item, index, account)));
  const canMore = historyOpen && (filtered.length > historyVisible || historyHasMore);
  more.hidden = !canMore;
  more.disabled = historyLoading || historyLoadingMore;
  more.textContent = historyLoadingMore ? "Loading…" : "Show More";
  paintHomeActivity();
}

function paintHomeActivity() {
  const list = $("home-activity-list");
  if (!list) return;
  list.replaceChildren();
  const wart = isWartChain();
  const rows = (wart ? displayedHistory() : chainRows).slice(0, 3);
  const loading = wart ? historyLoading : chainLoading;
  if (!rows.length) {
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = loading ? "Checking recent transactions…" : "Recent transactions show here.";
    list.append(note);
    return;
  }
  for (const item of rows) {
    const line = document.createElement("button");
    line.type = "button";
    line.className = "home-activity-line";
    if (wart) {
      const incoming = item.isIncoming != null ? item.isIncoming : item.direction === "in" || Boolean(item.isReward);
      const label = item.isReward ? "Reward" : incoming ? "Received" : "Sent";
      const amount = item.amount || item.amountRaw || "";
      line.textContent = amount ? `${label} · ${amount}` : (item.description || label);
    } else {
      line.textContent = [item.title || item.symbol || "Activity", item.amount].filter(Boolean).join(" · ");
    }
    line.addEventListener("click", () => showWalletPage("activity"));
    list.append(line);
  }
}

function paintPendingList() {
  const list = $("pending");
  const empty = $("pending-empty");
  if (!list || !empty) return;
  list.replaceChildren();
  empty.hidden = pendingItems.length > 0;
  for (const item of pendingItems) {
    const row = document.createElement("div");
    row.className = "tx-pending";
    const mark = badgeSpan({ label: pendingMark(item.type), ...pendingColors(item.type) });
    const body = document.createElement("div");
    body.className = "tx-pending-body";
    const title = document.createElement("div");
    title.className = "tx-pending-title";
    title.textContent = pendingLabel(item.type, item.data);
    const state = document.createElement("div");
    state.className = "tx-pending-state";
    state.textContent = "Pending";
    body.append(title, state);
    row.append(mark, body);
    if (item.hash) {
      const link = document.createElement("button");
      link.type = "button";
      link.className = "tx-value tx-link";
      link.dataset.openUrl = `${WART_EXPLORER}/tx/${item.hash}`;
      link.textContent = `${item.hash.slice(0, 8)}...`;
      row.append(link);
    }
    if (item.type === "limitSwap" && item.hash && networkId() === "defi") {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "tx-cancel";
      cancel.title = "Cancel";
      cancel.dataset.cancelOrder = item.hash;
      cancel.textContent = "Cancel";
      row.append(cancel);
    }
    list.append(row);
  }
}

function paintOrderList() {
  const list = $("orders");
  const empty = $("orders-empty");
  const refresh = $("orders-refresh");
  if (!list || !empty || !refresh) return;
  const count = orderGroups.reduce((sum, group) => sum + group.orders.length, 0);
  empty.hidden = ordersLoading || Boolean(ordersError) || count > 0;
  empty.textContent = "No open orders";
  refresh.disabled = ordersLoading;
  refresh.textContent = ordersLoading ? "Loading…" : "Refresh orders";
  if ($("orders-error")) $("orders-error").textContent = ordersError;
  list.replaceChildren();
  for (const group of orderGroups) {
    const card = document.createElement("div");
    card.className = "tx-card tx-card-static";
    const title = document.createElement("h3");
    title.className = "tx-order-title";
    title.textContent = group.name || "Asset";
    card.append(title);
    for (const order of group.orders) {
      const line = document.createElement("div");
      line.className = "tx-order";
      const head = document.createElement("div");
      head.className = "tx-row";
      const side = document.createElement("span");
      side.style.color = order.side === "Sell" ? TX_OUT : TX_IN;
      side.textContent = `${order.side} ${order.amount}`;
      const price = document.createElement("span");
      price.className = "tx-value";
      price.textContent = `${order.price} WART`;
      head.append(side, price);
      const filled = document.createElement("p");
      filled.className = "tx-order-filled";
      filled.textContent = `Filled: ${order.filled}`;
      line.append(head, filled);
      if (order.txHash) {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "defi-compact-btn";
        cancel.dataset.cancelOrder = order.txHash;
        cancel.textContent = "Cancel order";
        line.append(cancel);
      }
      card.append(line);
    }
    list.append(card);
  }
}

function paintChainActivity() {
  const note = $("activity-chain-note");
  const list = $("activity-chain-list");
  const chain = selectedChain();
  const spec = CHAIN_VIEW[chain] || { label: "Chain" };
  if (!note || !list) return;
  for (const button of document.querySelectorAll("#activity-chain [data-chain-tab]")) {
    button.classList.toggle("is-on", button.dataset.chainTab === chainTab);
  }
  const refresh = $("activity-chain-refresh");
  refresh.disabled = chainLoading;
  refresh.textContent = chainLoading ? "Loading…" : "Refresh";
  const explorer = $("activity-explorer");
  const url = chainExplorer(chain, activeAddress());
  explorer.hidden = !url;
  list.replaceChildren();
  if (!activeAddress()) {
    note.hidden = false;
    note.textContent = `${spec.label} needs an address before activity can load.`;
    paintHomeActivity();
    return;
  }
  if (chainTab === "tunnels") {
    note.hidden = false;
    note.textContent = "No tunnels from this wallet yet.";
    paintHomeActivity();
    return;
  }
  if (chainError) {
    note.hidden = false;
    note.textContent = chainError;
    paintHomeActivity();
    return;
  }
  if (chainLoading && chainRows.length === 0) {
    note.hidden = false;
    note.textContent = "Loading…";
    paintHomeActivity();
    return;
  }
  if (!chainRows.length) {
    note.hidden = false;
    note.textContent = `No ${spec.label} transactions yet.`;
    paintHomeActivity();
    return;
  }
  note.hidden = true;
  for (const row of chainRows) list.append(paintChainCard(row, spec.label));
  paintHomeActivity();
}

function paintActivity() {
  if (!$("activity") || !$("activity-wart")) return;
  const wart = isWartChain();
  $("activity-wart").hidden = !wart;
  $("activity-chain").hidden = wart;
  if (!wart) {
    paintChainActivity();
    return;
  }
  const ordersTab = $("activity-orders-tab");
  ordersTab.hidden = networkId() !== "defi";
  if (activityTab === "orders" && ordersTab.hidden) activityTab = "history";
  for (const button of $("activity-wart-tabs").querySelectorAll("[data-activity-tab]")) {
    button.classList.toggle("defi-compact-btn-active", button.dataset.activityTab === activityTab);
  }
  $("activity-history").hidden = activityTab !== "history";
  $("activity-pending").hidden = activityTab !== "pending";
  $("activity-orders").hidden = activityTab !== "orders";
  paintHistory();
  paintPendingList();
  paintOrderList();
}

function paintActivityDetail() {
  const rows = $("activity-detail-rows");
  const empty = $("activity-detail-empty");
  const title = $("activity-detail-title");
  if (!rows || !empty || !title) return;
  const item = activityDetail;
  if (!item) {
    title.textContent = "Activity";
    empty.hidden = false;
    rows.replaceChildren();
    return;
  }
  empty.hidden = true;
  title.textContent = item.action || "Activity";
  const pairs = [
    ["When", item.date],
    ["Action", item.action],
    ["Amount", item.amount],
    item.usdAmount && item.usdAmount !== "N/A" ? ["Value", item.usdAmount] : null,
    item.description ? ["Detail", item.description] : null,
    item.assetName ? ["Asset", item.assetName] : null,
    item.fee ? ["Fee", feeLabel(item)] : null,
    item.fromAddress ? ["From", item.fromAddress] : null,
    item.toAddress ? ["To", item.toAddress] : null,
    item.height != null ? ["Block", String(item.height)] : null,
    item.confirmations != null ? ["Confirmations", String(item.confirmations)] : null,
    item.txHash ? ["Transaction", item.txHash] : null,
  ].filter((row) => row && row[1]);
  rows.replaceChildren();
  for (const [label, value] of pairs) rows.append(txLine(label, value));
}

function openActivityDetail(item) {
  activityDetail = item;
  paintActivityDetail();
  showWalletPage("activity-detail");
}

async function loadWartHistory({ append = false, gen = refreshGen } = {}) {
  if (!session || !isWartChain()) return;
  const ticket = ++activityFetch;
  const address = session.address;
  const defi = networkId() === "defi";
  const filter = historyFilter;
  const stale = () => ticket !== activityFetch || gen !== refreshGen;
  if (append) historyLoadingMore = true;
  else {
    historyLoading = true;
    historyError = "";
    historyVisible = 7;
  }
  paintActivity();
  try {
    let loaded = false;
    if (defi && !(append && historyMode === "node")) {
      try {
        const page = append && historyMode === "indexer" ? historyNextPage : 1;
        const result = await fetchIndexerHistory(address, { page, filter });
        if (stale()) return;
        historyMode = "indexer";
        historyHasMore = Boolean(result.hasMore);
        historyNextPage = result.nextPage || page + 1;
        historyFromId = null;
        historyAll = append ? historyAll.concat(result.items) : result.items;
        historyError = "";
        loaded = true;
      } catch (error) {
        if (append && historyMode === "indexer") throw error;
      }
    }
    if (!loaded) {
      const before = append && historyFromId != null ? historyFromId : 4294967295;
      let data;
      try {
        data = await nodeGet(`account/${address}/history/${before}`);
      } catch (error) {
        if (!append && /not found/i.test(error.message || "")) data = { perBlock: [] };
        else throw error;
      }
      if (stale()) return;
      const items = historyItemsFromNode(data, address);
      historyMode = "node";
      historyAll = append ? historyAll.concat(items) : items;
      const fromId = typeof data?.fromId === "number" && data.fromId > 0 ? data.fromId : null;
      historyFromId = fromId;
      historyHasMore = items.length > 0 && fromId != null;
      historyError = "";
    }
  } catch (error) {
    if (stale()) return;
    historyError = error.message || "History unavailable on this node";
    if (!append) {
      historyAll = [];
      historyHasMore = false;
    }
  } finally {
    if (!stale()) {
      historyLoading = false;
      historyLoadingMore = false;
      paintActivity();
    }
  }
}

async function loadChainActivity(gen = refreshGen) {
  const ticket = ++activityFetch;
  const chain = selectedChain();
  const address = activeAddress();
  const stale = () => ticket !== activityFetch || gen !== refreshGen;
  chainLoading = true;
  chainError = "";
  paintActivity();
  if (!address) {
    if (stale()) return;
    chainRows = [];
    chainLoading = false;
    paintActivity();
    return;
  }
  try {
    const rows = await readChainActivity(chain, address);
    if (stale()) return;
    chainRows = rows;
    chainError = "";
  } catch (error) {
    if (stale()) return;
    chainRows = [];
    chainError = error.message || "Activity is unavailable.";
  } finally {
    if (!stale()) {
      chainLoading = false;
      paintActivity();
    }
  }
}

function showMoreHistory() {
  const filtered = displayedHistory();
  if (filtered.length > historyVisible) {
    historyVisible += 7;
    paintActivity();
    return;
  }
  if (historyHasMore && !historyLoadingMore && !historyLoading) {
    historyVisible += 7;
    void loadWartHistory({ append: true });
  }
}

function chooseHistoryFilter(id) {
  historyFilterOpen = false;
  if (id === historyFilter) {
    paintActivity();
    return;
  }
  historyFilter = id;
  historyVisible = 7;
  if (historyMode === "node") {
    paintActivity();
    return;
  }
  historyAll = [];
  historyHasMore = false;
  void loadWartHistory({ append: false });
}

function onActivityClick(event) {
  const copy = event.target.closest("[data-copy]");
  if (copy) {
    event.stopPropagation();
    copyText(copy.dataset.copy || "");
    return;
  }
  const open = event.target.closest("[data-open-url]");
  if (open) {
    event.stopPropagation();
    openUrl(open.dataset.openUrl);
    return;
  }
  const cancel = event.target.closest("[data-cancel-order]");
  if (cancel) {
    event.stopPropagation();
    void cancelOrder({ txHash: cancel.dataset.cancelOrder });
    return;
  }
  const tab = event.target.closest("[data-activity-tab]");
  if (tab) {
    activityTab = tab.dataset.activityTab;
    paintActivity();
    return;
  }
  const chain = event.target.closest("[data-chain-tab]");
  if (chain) {
    chainTab = chain.dataset.chainTab;
    paintActivity();
    return;
  }
  const filter = event.target.closest("[data-history-filter]");
  if (filter) {
    chooseHistoryFilter(filter.dataset.historyFilter);
    return;
  }
  if (event.target.closest("#activity-filter-toggle")) {
    historyFilterOpen = !historyFilterOpen;
    paintActivity();
    return;
  }
  if (event.target.closest("#activity-refresh")) {
    void loadWartHistory({ append: false });
    return;
  }
  if (event.target.closest("#activity-hide")) {
    historyOpen = !historyOpen;
    paintActivity();
    return;
  }
  if (event.target.closest("#activity-more")) {
    showMoreHistory();
    return;
  }
  if (event.target.closest("#activity-chain-refresh")) {
    void loadChainActivity();
    return;
  }
  if (event.target.closest("#activity-explorer")) {
    const url = chainExplorer(selectedChain(), activeAddress());
    if (url) openUrl(url);
    return;
  }
  if (event.target.closest("#orders-refresh")) {
    void refreshOrders();
    return;
  }
  const card = event.target.closest("[data-history-index]");
  if (card) {
    const item = visibleHistory()[Number(card.dataset.historyIndex)];
    if (item) openActivityDetail(item);
    return;
  }
  const chainCard = event.target.closest("[data-chain-url]");
  if (chainCard?.dataset.chainUrl) openUrl(chainCard.dataset.chainUrl);
}

function onActivityKey(event) {
  if (event.key !== "Enter" && event.key !== " ") return;
  const card = event.target.closest("[data-history-index], [data-chain-url]");
  if (!card || event.target.closest("button")) return;
  event.preventDefault();
  card.click();
}

function orderRecord(order, side) {
  const tx = order?.transaction || order || {};
  const body = tx.data || order || {};
  const txHash = String(order?.txHash || tx.hash || order?.hash || "").toLowerCase();
  const isBuy = side ? side === "Buy" : (order?.isBuy === true || body.isBuy === true || body.buy === true || String(order?.side || body.side || "").toLowerCase() === "buy");
  return {
    txHash,
    side: isBuy ? "Buy" : "Sell",
    amount: order?.amount?.str || body.amount?.str || order?.amount || "?",
    price: order?.formattedLimitPrice ?? order?.limit?.doubleAdjusted ?? body.limit?.doubleAdjusted ?? body.limit?.hex ?? body.limit ?? "?",
    filled: order?.filled?.str || "0",
  };
}

function ordersFrom(data) {
  const rows = Array.isArray(data) ? data : data?.orders || data?.openOrders || [];
  if (rows.some((row) => row && (row.baseAsset || row.wartToAssetSwaps || row.assetToWartSwaps))) {
    return rows.map((group) => ({
      name: group.baseAsset?.name || "Asset",
      orders: [
        ...(Array.isArray(group.wartToAssetSwaps) ? group.wartToAssetSwaps : []).map((order) => orderRecord(order, "Buy")),
        ...(Array.isArray(group.assetToWartSwaps) ? group.assetToWartSwaps : []).map((order) => orderRecord(order, "Sell")),
      ].filter((order) => /^[0-9a-f]{64}$/.test(order.txHash)),
    })).filter((group) => group.orders.length);
  }
  const orders = [];
  for (const entry of rows) {
    if (!entry || typeof entry !== "object") continue;
    const order = orderRecord(entry);
    if (/^[0-9a-f]{64}$/.test(order.txHash)) orders.push(order);
  }
  return orders.length ? [{ name: "Orders", orders }] : [];
}

function pendingFrom(data) {
  const rows = Array.isArray(data) ? data : data?.entries || data?.transactions || [];
  const items = [];
  for (const entry of rows) {
    if (!entry || typeof entry !== "object") continue;
    const tx = entry.transaction || entry;
    items.push({
      type: String(entry.type || tx.type || "Pending"),
      hash: String(tx.hash || entry.hash || ""),
      data: tx.data || entry.data || {},
    });
  }
  return items;
}

async function refreshPending() {
  if (!$("pending") || !session || !isWartChain()) {
    pendingItems = [];
    paintActivity();
    return;
  }
  try {
    pendingItems = pendingFrom(await nodeGet(`account/${session.address}/mempool`));
  } catch (error) {
    pendingItems = [];
    if (error?.message && !/not found/i.test(error.message)) ordersError = ordersError || "";
  }
  paintActivity();
}

async function refreshOrders() {
  if (!$("orders")) return;
  if (!session || networkId() !== "defi") {
    orderGroups = [];
    ordersLoading = false;
    paintActivity();
    return;
  }
  ordersLoading = true;
  ordersError = "";
  paintActivity();
  try {
    orderGroups = ordersFrom(await nodeGet(`account/${session.address}/open_orders`));
    ordersError = "";
  } catch (error) {
    orderGroups = [];
    ordersError = /not found/i.test(error.message || "") ? "" : (error.message || "Orders unavailable");
  } finally {
    ordersLoading = false;
    paintActivity();
  }
}

async function liveBalance() {
  const data = await nodeGet(`account/${session.address}/wart_balance`).catch(() =>
    nodeGet(`account/${session.address}/balance`),
  );
  balance = { kind: "wart", chain: networkId(), ...breakdownOf(data) };
  renderBalance();
  return balance;
}

async function cancelOrder(item) {
  if (!session) return;
  ordersError = "";
  if ($("orders-error")) $("orders-error").textContent = "";
  try {
    const lookup = await nodeGet(`transaction/lookup/${item.txHash}`);
    const signed = lookup?.transaction?.signedCommon || lookup?.signedCommon || {};
    if (signed.pinHeight == null || signed.nonceId == null) {
      throw new Error("That order has no pin to cancel");
    }
    const feeText = "0.001";
    const fee = await roundedFeeE8(feeText);
    const live = await liveBalance();
    if (fee > live.available) throw new Error(insufficientMessage(live));
    const head = await nodeGet("chain/head");
    const chain = head.chainHead || head;
    const tx = await signHeld("cancel", {
      pinHash: chain.pinHash,
      pinHeight: chain.pinHeight,
      nonceId: crypto.getRandomValues(new Uint32Array(1))[0],
      feeE8: fee,
      cancelHeight: signed.pinHeight,
      cancelNonceId: signed.nonceId,
    });
    const result = await nodePost("transaction/add", tx);
    const submitted = `Cancel submitted ${result?.txHash || result?.hash || ""}`.trim();
    await refreshWallet();
    ordersError = submitted;
    if ($("orders-error")) $("orders-error").textContent = ordersError;
  } catch (error) {
    ordersError = error.message;
    if ($("orders-error")) $("orders-error").textContent = ordersError;
  }
}

const marketReview = {};

async function reviewMarket(event, spec) {
  event.preventDefault();
  if (!session) return;
  $(spec.error).textContent = "";
  if (networkId() !== "defi") {
    $(spec.error).textContent = "This action is on the DeFi testnet.";
    return;
  }
  let built;
  try {
    built = await spec.build();
  } catch (error) {
    marketReview[spec.id] = null;
    $(spec.review).hidden = true;
    $(spec.button).textContent = spec.reviewLabel;
    $(spec.error).textContent = error.message;
    return;
  }
  if (!marketReview[spec.id]) {
    marketReview[spec.id] = built;
    $(spec.review).hidden = false;
    $(spec.review).textContent = built.summary;
    $(spec.button).textContent = spec.sendLabel;
    return;
  }
  try {
    const fee = await roundedFeeE8(built.feeText);
    const live = await liveBalance();
    if (built.wartSpend + fee > live.available) throw new Error(insufficientMessage(live));
    const head = await nodeGet("chain/head");
    const chain = head.chainHead || head;
    if (!chain.pinHash || chain.pinHeight == null) throw new Error("Chain head is missing a pin");
    if (built.guard) await built.guard();
    const tx = await built.sign({
      pinHash: chain.pinHash,
      pinHeight: chain.pinHeight,
      nonceId: crypto.getRandomValues(new Uint32Array(1))[0],
      feeE8: fee,
    });
    const result = await nodePost("transaction/add", tx);
    $(spec.review).hidden = false;
    $(spec.review).textContent = `Submitted ${result?.txHash || result?.hash || "submitted"}`;
    $(spec.button).textContent = spec.reviewLabel;
    marketReview[spec.id] = null;
    if (spec.id === "swap") celebrateWallet();
    await refreshWallet();
  } catch (error) {
    marketReview[spec.id] = null;
    $(spec.review).hidden = true;
    $(spec.button).textContent = spec.reviewLabel;
    $(spec.error).textContent = error.message;
  }
}

function assetHashFrom(value) {
  const clean = String(value || "").trim().replace(/^0x/i, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) throw new Error("Enter an asset hash, or find one by name.");
  return clean;
}

function assetsFrom(data) {
  const rows = Array.isArray(data)
    ? data
    : data?.assets || data?.matches || data?.asset || (data && (data.hash || data.assetHash) ? [data] : []);
  const list = Array.isArray(rows) ? rows : [rows];
  return list
    .map((row) => ({
      hash: String(row.hash || row.assetHash || row.asset || "").replace(/^0x/i, "").toLowerCase(),
      name: row.name || row.token?.name || "Asset",
      decimals: Number(row.decimals ?? row.token?.decimals ?? 8),
    }))
    .filter((row) => /^[0-9a-f]{64}$/.test(row.hash));
}

function parseUnits(input, decimals) {
  const places = Number(decimals);
  if (!Number.isInteger(places) || places < 0 || places > 18) return null;
  const text = String(input ?? "").trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  if (frac.length > places) return null;
  const scale = 10n ** BigInt(places);
  const padded = (frac + "0".repeat(places)).slice(0, places);
  return BigInt(whole) * scale + (places ? BigInt(padded) : 0n);
}

function formatUnits(value, decimals) {
  const places = Number(decimals);
  const raw = BigInt(value);
  const scale = 10n ** BigInt(places || 0);
  const whole = raw / scale;
  if (!places) return whole.toString();
  const frac = (raw % scale).toString().padStart(places, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

function decimalsField(id) {
  const decimals = Number($(id).value);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("Decimals must be a whole number from 0 to 18");
  }
  return decimals;
}

function requireFee(id) {
  const feeText = $(id).value.trim();
  const parsed = parseWartToE8(feeText);
  if (parsed == null || parsed <= 0n) throw new Error("Enter a fee greater than 0");
  return feeText;
}

function rawUnits(value, decimals) {
  if (value == null) return 0n;
  if (typeof value === "object") {
    if (value.u64 != null || value.E8 != null || value.amount != null) return e8Of(value);
    if (value.str != null) return parseUnits(String(value.str), decimals) ?? 0n;
    return 0n;
  }
  if (typeof value === "string" || typeof value === "number") return parseUnits(String(value), decimals) ?? 0n;
  return 0n;
}

function tokenShort(live, label) {
  const locked = live.locked + live.mempool;
  return `Only ${formatUnits(live.available, live.decimals)} ${label} free; ${formatUnits(locked, live.decimals)} locked in open orders.`;
}

async function assetBalance(hash, decimals) {
  let data;
  try {
    data = await nodeGet(`account/${session.address}/balance/${hash}`);
  } catch (error) {
    if (/not found|unknown account|does not exist|code 56/i.test(error.message)) {
      return { total: 0n, locked: 0n, mempool: 0n, available: 0n, decimals, name: "tokens" };
    }
    throw error;
  }
  const token = data?.token || {};
  const places = Number.isInteger(token.decimals) ? token.decimals : decimals;
  const box = data?.balance && typeof data.balance === "object" ? data.balance : data?.balance ?? data;
  const total = rawUnits(box?.total ?? box, places);
  const locked = rawUnits(box?.locked, places);
  const mempool = rawUnits(box?.mempool, places);
  const spent = locked + mempool;
  return {
    total,
    locked,
    mempool,
    available: total > spent ? total - spent : 0n,
    decimals: places,
    name: token.name || "tokens",
  };
}

let swapAsset = null;

function selectedSwapAsset() {
  const query = $("swap-query").value.trim();
  const hash = query.replace(/^0x/i, "").toLowerCase();
  if (/^[0-9a-f]{64}$/.test(hash)) {
    const known = swapAsset && swapAsset.hash === hash ? swapAsset : null;
    return {
      hash,
      name: known?.name || "Asset",
      decimals: known?.decimals ?? decimalsField("swap-decimals"),
    };
  }
  if (swapAsset) return swapAsset;
  throw new Error("Enter an asset hash, or find one by name.");
}

function rememberAsset(row) {
  swapAsset = row;
  $("swap-query").value = row.hash;
  $("swap-decimals").value = String(row.decimals);
  marketReview.swap = null;
  $("swap-review").hidden = true;
  $("swap-button").textContent = "Review swap";
}

async function findSwapAssets() {
  $("swap-error").textContent = "";
  const hits = $("swap-hits");
  hits.replaceChildren();
  const raw = $("swap-query").value.trim();
  try {
    let rows;
    if (/^(0x)?[0-9a-fA-F]{64}$/.test(raw)) {
      const hash = raw.replace(/^0x/i, "").toLowerCase();
      const data = await nodeGet(`asset/lookup/${hash}`);
      rows = assetsFrom(data);
      if (!rows.length) {
        const token = data?.token || data?.asset || data || {};
        rows = [{
          hash,
          name: token.name || "Asset",
          decimals: Number(token.decimals ?? 8),
        }];
      }
    } else {
      const prefix = raw.replace(/[^A-Za-z0-9]/g, "").slice(0, 5);
      rows = assetsFrom(await nodeGet(`asset/complete?namePrefix=${prefix}`));
    }
    if (!rows.length) {
      $("swap-error").textContent = "No assets matched.";
      return;
    }
    for (const row of rows.slice(0, 8)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${row.name} · ${row.hash.slice(0, 8)}`;
      button.addEventListener("click", () => rememberAsset(row));
      hits.append(button);
    }
  } catch (error) {
    $("swap-error").textContent = error.message;
  }
}

async function fillSwapMax() {
  $("swap-error").textContent = "";
  try {
    const buying = $("swap-side").value !== "sell";
    if (buying) {
      const live = await liveBalance();
      const fee = await roundedFeeE8($("swap-fee").value || "0.001");
      const room = live.available > fee ? live.available - fee : 0n;
      $("swap-amount").value = formatE8(room);
    } else {
      const asset = selectedSwapAsset();
      const live = await assetBalance(asset.hash, decimalsField("swap-decimals"));
      $("swap-amount").value = formatUnits(live.available, live.decimals);
    }
    marketReview.swap = null;
    $("swap-review").hidden = true;
    $("swap-button").textContent = "Review swap";
  } catch (error) {
    $("swap-error").textContent = error.message;
  }
}

const DRY = {
  pinHash: "22".repeat(32),
  pinHeight: 1,
  nonceId: 1,
  feeE8: 100000n,
};

function swapSpec() {
  return {
    id: "swap",
    error: "swap-error",
    review: "swap-review",
    button: "swap-button",
    reviewLabel: "Review swap",
    sendLabel: "Place order",
    async build() {
      const asset = selectedSwapAsset();
      const decimals = decimalsField("swap-decimals");
      const isBuy = $("swap-side").value !== "sell";
      const amountText = $("swap-amount").value.trim();
      const amountRaw = parseUnits(amountText, isBuy ? 8 : decimals);
      if (amountRaw == null || amountRaw <= 0n) throw new Error("Enter an amount greater than 0");
      const price = $("swap-price").value.trim();
      if (!/^\d+(\.\d+)?$/.test(price) || Number(price) <= 0) throw new Error("Enter a limit price greater than 0");
      const feeText = requireFee("swap-fee");
      const feeE8 = parseWartToE8(feeText);
      let wartSpend = 0n;
      const wartLive = await liveBalance();
      if (isBuy) {
        const wart = parseWartToE8(amountText);
        if (wart == null) throw new Error("Enter a WART amount with at most 8 decimals");
        wartSpend = wart;
        if (wart + feeE8 > wartLive.available) throw new Error(insufficientMessage(wartLive));
      } else if (feeE8 > wartLive.available) {
        throw new Error(insufficientMessage(wartLive));
      } else {
        const live = await assetBalance(asset.hash, decimals);
        if (amountRaw > live.available) throw new Error(tokenShort(live, live.name || asset.name));
      }
      const signed = await signHeld("limitSwap", {
        ...DRY,
        assetHash: asset.hash,
        isBuy,
        amount: amountText,
        limitPrice: price,
        decimals,
      });
      if (!signed.signature65) throw new Error("Could not build this order");
      const side = isBuy ? "Buy" : "Sell";
      const unit = isBuy ? "WART" : asset.name;
      return {
        summary: `${swapDexMode === "market" ? "Pool spot. " : ""}${side} ${amountText} ${unit} at ${price} WART. Fee ${feeText} WART.`,
        feeText,
        wartSpend,
        guard: isBuy
          ? null
          : async () => {
            const live = await assetBalance(asset.hash, decimals);
            if (amountRaw > live.available) throw new Error(tokenShort(live, live.name || asset.name));
          },
        sign(ctx) {
          return signHeld("limitSwap", {
            ...ctx,
            assetHash: asset.hash,
            isBuy,
            amount: amountText,
            limitPrice: price,
            decimals,
          });
        },
      };
    },
  };
}

function depositSpec() {
  return {
    id: "deposit",
    error: "liq-error",
    review: "liq-review",
    button: "liq-button",
    reviewLabel: "Review deposit",
    sendLabel: "Deposit",
    async build() {
      const hash = assetHashFrom($("liq-asset").value);
      const decimals = decimalsField("liq-decimals");
      const assetText = $("liq-asset-amount").value.trim();
      const wartText = $("liq-wart").value.trim();
      const assetRaw = parseUnits(assetText, decimals);
      const wart = parseWartToE8(wartText);
      if (assetRaw == null || assetRaw <= 0n) throw new Error("Enter an asset amount greater than 0");
      if (wart == null || wart <= 0n) throw new Error("Enter a WART amount greater than 0, with at most 8 decimals");
      const feeText = requireFee("liq-fee");
      const live = await liveBalance();
      if (wart + parseWartToE8(feeText) > live.available) throw new Error(insufficientMessage(live));
      const tokens = await assetBalance(hash, decimals);
      if (assetRaw > tokens.available) throw new Error(tokenShort(tokens, tokens.name));
      const signed = await signHeld("liquidityDeposit", {
        ...DRY,
        assetHash: hash,
        assetAmount: assetText,
        wartAmount: wartText,
        decimals,
      });
      if (!signed.signature65) throw new Error("Could not build this deposit");
      return {
        summary: `Deposit ${assetText} ${tokens.name} and ${wartText} WART. Fee ${feeText} WART.`,
        feeText,
        wartSpend: wart,
        guard: async () => {
          const again = await assetBalance(hash, decimals);
          if (assetRaw > again.available) throw new Error(tokenShort(again, again.name));
        },
        sign(ctx) {
          return signHeld("liquidityDeposit", {
            ...ctx,
            assetHash: hash,
            assetAmount: assetText,
            wartAmount: wartText,
            decimals,
          });
        },
      };
    },
  };
}

function withdrawSpec() {
  return {
    id: "withdraw",
    error: "liq-out-error",
    review: "liq-out-review",
    button: "liq-out-button",
    reviewLabel: "Review withdrawal",
    sendLabel: "Withdraw",
    async build() {
      const hash = assetHashFrom($("liq-asset").value);
      const shares = $("liq-shares").value.trim();
      if (parseWartToE8(shares) == null || parseWartToE8(shares) <= 0n) {
        throw new Error("Enter LP shares greater than 0, with at most 8 decimals");
      }
      const feeText = requireFee("liq-fee");
      const wartLive = await liveBalance();
      if (parseWartToE8(feeText) > wartLive.available) throw new Error(insufficientMessage(wartLive));
      const signed = await signHeld("liquidityWithdraw", {
        ...DRY,
        assetHash: hash,
        shares,
      });
      if (!signed.signature65) throw new Error("Could not build this withdrawal");
      return {
        summary: `Withdraw ${shares} LP shares. Fee ${feeText} WART.`,
        feeText,
        wartSpend: 0n,
        sign(ctx) {
          return signHeld("liquidityWithdraw", {
            ...ctx,
            assetHash: hash,
            shares,
          });
        },
      };
    },
  };
}

function mintSpec() {
  return {
    id: "mint",
    error: "mint-error",
    review: "mint-review",
    button: "mint-button",
    reviewLabel: "Review mint",
    sendLabel: "Mint asset",
    async build() {
      const name = $("mint-name").value.trim();
      if (!/^[\x20-\x7e]{1,5}$/.test(name)) throw new Error("Asset name must be 1 to 5 characters");
      const decimals = decimalsField("mint-decimals");
      const supply = $("mint-supply").value.trim();
      if (parseUnits(supply, decimals) == null || parseUnits(supply, decimals) <= 0n) {
        throw new Error("Enter a total supply greater than 0");
      }
      const feeText = requireFee("mint-fee");
      const wartLive = await liveBalance();
      if (parseWartToE8(feeText) > wartLive.available) throw new Error(insufficientMessage(wartLive));
      const signed = await signHeld("assetCreation", {
        ...DRY,
        name,
        supply,
        decimals,
      });
      if (!signed.signature65) throw new Error("Could not build this mint");
      return {
        summary: `Mint ${supply} ${name} with ${decimals} decimals. Fee ${feeText} WART.`,
        feeText,
        wartSpend: 0n,
        sign(ctx) {
          return signHeld("assetCreation", {
            ...ctx,
            name,
            supply,
            decimals,
          });
        },
      };
    },
  };
}

function armMarketReset(id, reviewId, buttonId, label, fields) {
  const reset = () => {
    marketReview[id] = null;
    $(reviewId).hidden = true;
    $(buttonId).textContent = typeof label === "function" ? label() : label;
  };
  for (const field of fields) {
    $(field).addEventListener("input", reset);
    $(field).addEventListener("change", reset);
  }
}

function clearReview() {
  reviewing = false;
  $("send-review").hidden = true;
  $("send-button").textContent = "Review send";
}

async function roundedFeeE8(feeText) {
  const parsed = parseWartToE8(feeText);
  if (parsed == null || parsed <= 0n) throw new Error("Enter a fee greater than 0");
  const data = await nodeGet(`tools/encode16bit/from_string/${feeText.trim()}`);
  const rounded = data.roundedE8 ?? data.rounded?.E8;
  if (rounded == null) throw new Error("The node did not return a rounded fee");
  return BigInt(rounded);
}

function insufficientMessage(live) {
  const locked = live.locked + live.mempool;
  return `Only ${formatE8(live.available)} free; ${formatE8(locked)} locked in open orders.`;
}

async function reviewOrSendEvm(event, chain) {
  event.preventDefault();
  if (!session) return;
  if (!session.evmAddress) {
    setSendError(chain === "hemi" ? "Hemi needs a recovery phrase." : "Ethereum needs a recovery phrase.");
    clearReview();
    return;
  }
  setSendError("");
  const to = $("send-to").value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(to)) {
    setSendError("That recipient is not an Ethereum address.");
    clearReview();
    return;
  }
  const amount = parseUnits($("send-amount").value, 18);
  if (amount == null || amount <= 0n) {
    setSendError("Enter an amount greater than 0.");
    clearReview();
    return;
  }
  const spec = CHAIN_VIEW[chain];
  let live;
  let reserve;
  try {
    live = await readNativeBalance(chain, session.evmAddress);
    reserve = await evmTransferReserve(chain);
    const rows = balance?.chain === chain && Array.isArray(balance.rows)
      ? balance.rows.map((row) => (row.native ? { ...row, amount: live.amount } : row))
      : undefined;
    balance = { kind: "native", chain, ...live, rows };
    renderBalance();
  } catch (error) {
    setSendError(error.message);
    clearReview();
    return;
  }
  if (amount + reserve > live.amount) {
    const room = live.amount > reserve ? live.amount - reserve : 0n;
    $("send-amount").value = formatNative(room, 18);
    setSendError(`Only ${formatNative(live.amount, 18)} ${spec.symbol} available, and the network fee is extra.`);
    clearReview();
    return;
  }
  if (!reviewing) {
    reviewing = true;
    $("send-review").hidden = false;
    $("send-review").textContent = `Send ${formatNative(amount, 18)} ${spec.symbol} to ${to} on ${spec.label}. The network fee is extra.`;
    $("send-button").textContent = `Send ${spec.symbol}`;
    return;
  }
  try {
    const hash = await vaultCall("sendNativeEvm", { to, amount, chain });
    $("send-review").hidden = false;
    $("send-review").textContent = `Submitted ${hash}`;
    $("send-to").value = "";
    $("send-amount").value = "";
    reviewing = false;
    $("send-button").textContent = "Review send";
    await refreshWallet();
  } catch (error) {
    setSendError(error.message);
    clearReview();
  }
}

async function reviewOrSendBtc(event) {
  event.preventDefault();
  if (!session) return;
  if (!session.btcAddress) {
    setSendError("Bitcoin needs a recovery phrase.");
    clearReview();
    return;
  }
  setSendError("");
  let to;
  try {
    to = assertBtcAddress($("send-to").value);
  } catch (error) {
    setSendError(error.message);
    clearReview();
    return;
  }
  const amount = parseUnits($("send-amount").value, 8);
  if (amount == null || amount <= 0n) {
    setSendError("Enter an amount greater than 0, with at most 8 decimals.");
    clearReview();
    return;
  }
  let utxos;
  let rate;
  try {
    [utxos, rate] = await Promise.all([fetchBtcUtxos(session.btcAddress), fetchBtcFeeRate()]);
  } catch (error) {
    setSendError(error.message);
    clearReview();
    return;
  }
  const confirmed = utxos.filter((row) => row.confirmed !== false);
  const max = maxSendableBtc(confirmed, rate);
  const pending = utxos
    .filter((row) => row.confirmed === false)
    .reduce((sum, row) => sum + BigInt(row.value), 0n);
  if (amount > max) {
    $("send-amount").value = formatUnits(max, 8);
    const pendingNote = pending > 0n ? ` ${formatUnits(pending, 8)} BTC is still confirming.` : "";
    setSendError(`Only ${formatUnits(max, 8)} BTC can be sent after the network fee.${pendingNote}`);
    clearReview();
    return;
  }
  if (!reviewing) {
    reviewing = true;
    $("send-review").hidden = false;
    $("send-review").textContent = `Send ${formatUnits(amount, 8)} BTC to ${to}. Miner fee is about ${rate} sat/vB and comes out of the balance.`;
    $("send-button").textContent = "Send BTC";
    return;
  }
  try {
    const txid = await vaultCall("sendBtc", { to, amount });
    $("send-review").hidden = false;
    $("send-review").textContent = `Submitted ${txid}`;
    $("send-to").value = "";
    $("send-amount").value = "";
    reviewing = false;
    $("send-button").textContent = "Review send";
    await refreshWallet();
  } catch (error) {
    setSendError(error.message);
    clearReview();
  }
}

async function reviewOrSendSol(event) {
  event.preventDefault();
  if (!session) return;
  setSendError("");
  if (!session.hasPhrase || !session.solAddress) {
    setSendError("Solana needs a recovery phrase.");
    clearReview();
    return;
  }
  let to = "";
  try {
    assertSolAddress($("send-to").value);
    to = $("send-to").value.trim();
  } catch (error) {
    setSendError(error.message);
    clearReview();
    return;
  }
  const amount = parseUnits($("send-amount").value, 9);
  if (amount == null || amount <= 0n) {
    setSendError("Enter an amount greater than 0.");
    clearReview();
    return;
  }
  let max;
  try {
    max = await maxSendableSol(session.solAddress);
  } catch (error) {
    setSendError(error.message);
    clearReview();
    return;
  }
  if (amount > max) {
    $("send-amount").value = formatUnits(max, 9);
    setSendError(`Only ${formatUnits(max, 9)} SOL can be sent after the network fee and the rent reserve.`);
    clearReview();
    return;
  }
  if (!reviewing) {
    reviewing = true;
    $("send-review").hidden = false;
    $("send-review").textContent = `Send ${formatUnits(amount, 9)} SOL to ${to}. The fee and rent reserve stay in the account.`;
    $("send-button").textContent = "Send SOL";
    return;
  }
  try {
    const signature = await vaultCall("sendSol", { to, amount });
    $("send-review").hidden = false;
    $("send-review").textContent = `Submitted ${signature}`;
    $("send-to").value = "";
    $("send-amount").value = "";
    reviewing = false;
    $("send-button").textContent = "Review send";
    await refreshWallet();
  } catch (error) {
    setSendError(error.message);
    clearReview();
  }
}

async function reviewOrSend(event) {
  const chain = selectedChain();
  if (chain === "ethereum" || chain === "hemi") return reviewOrSendEvm(event, chain);
  if (chain === "bitcoin") return reviewOrSendBtc(event);
  if (chain === "solana") return reviewOrSendSol(event);
  event.preventDefault();
  if (!session || !isWartChain(chain)) return;
  setSendError("");
  const to = $("send-to").value.trim().replace(/^0x/i, "").toLowerCase();
  if (!validateAddress(to)) {
    setSendError("That recipient address is not a valid Warthog address.");
    clearReview();
    return;
  }
  const amount = parseWartToE8($("send-amount").value);
  if (amount == null || amount <= 0n) {
    setSendError("Enter an amount greater than 0, with at most 8 decimals.");
    clearReview();
    return;
  }
  let fee;
  try {
    fee = await roundedFeeE8($("send-fee").value);
  } catch (error) {
    setSendError(error.message);
    clearReview();
    return;
  }
  let live;
  try {
    const data = await nodeGet(`account/${session.address}/wart_balance`).catch(() =>
      nodeGet(`account/${session.address}/balance`),
    );
    live = { kind: "wart", chain: networkId(), ...breakdownOf(data) };
    balance = live;
    renderBalance();
  } catch (error) {
    setSendError(error.message);
    clearReview();
    return;
  }
  if (amount + fee > live.available) {
    const room = live.available > fee ? live.available - fee : 0n;
    $("send-amount").value = formatE8(room);
    setSendError(insufficientMessage(live));
    clearReview();
    return;
  }
  if (!reviewing) {
    reviewing = true;
    const review = $("send-review");
    review.hidden = false;
    review.textContent = `Send ${formatE8(amount)} WART to ${to} on ${network().label}. Fee ${formatE8(fee)} WART.`;
    $("send-button").textContent = "Send WART";
    return;
  }
  try {
    const head = await nodeGet("chain/head");
    const chain = head.chainHead || head;
    if (!chain.pinHash || chain.pinHeight == null) {
      throw new Error("Chain head is missing a pin");
    }
    const nonce = crypto.getRandomValues(new Uint32Array(1))[0];
    const tx = await signHeld("transfer", {
      pinHash: chain.pinHash,
      pinHeight: chain.pinHeight,
      nonceId: nonce,
      feeE8: fee,
      toAddr: to,
      amountE8: amount,
      network: networkId(),
    });
    const result = await nodePost("transaction/add", tx);
    const hash = result?.txHash || result?.hash || "submitted";
    $("send-review").hidden = false;
    $("send-review").textContent = `Submitted ${hash}`;
    $("send-to").value = "";
    $("send-amount").value = "";
    reviewing = false;
    $("send-button").textContent = "Review send";
    celebrateWallet();
    await refreshWallet();
  } catch (error) {
    setSendError(error.message);
    clearReview();
  }
}

async function fillMax() {
  if (!session) return;
  setSendError("");
  const chain = selectedChain();
  try {
    if (chain === "ethereum" || chain === "hemi") {
      if (!session.evmAddress) throw new Error(chain === "hemi" ? "Hemi needs a recovery phrase." : "Ethereum needs a recovery phrase.");
      if (!balance || balance.chain !== chain) await refreshWallet();
      const reserve = await evmTransferReserve(chain);
      const have = balance && balance.kind === "native" ? balance.amount : 0n;
      const room = have > reserve ? have - reserve : 0n;
      $("send-amount").value = formatNative(room, 18);
      clearReview();
      return;
    }
    if (chain === "bitcoin") {
      if (!session.btcAddress) throw new Error("Bitcoin needs a recovery phrase.");
      const [utxos, rate] = await Promise.all([fetchBtcUtxos(session.btcAddress), fetchBtcFeeRate()]);
      const max = maxSendableBtc(utxos.filter((row) => row.confirmed !== false), rate);
      $("send-amount").value = formatUnits(max, 8);
      clearReview();
      return;
    }
    if (chain === "solana") {
      if (!session.solAddress) throw new Error("Solana needs a recovery phrase.");
      const max = await maxSendableSol(session.solAddress);
      $("send-amount").value = formatUnits(max, 9);
      clearReview();
      return;
    }
    if (!isWartChain(chain)) return;
    if (!balance) await refreshWallet();
    const fee = await roundedFeeE8($("send-fee").value || "0.001");
    const room = balance && balance.available > fee ? balance.available - fee : 0n;
    $("send-amount").value = formatE8(room);
    clearReview();
  } catch (error) {
    setSendError(error.message);
  }
}

async function saveAccount(account, password) {
  const sealed = await sealKey(account.privateKey, password);
  const record = { ...sealed, address: account.address };
  if (account.phrase) record.phrase = await sealKey(account.phrase, password);
  localStorage.setItem(STORE, JSON.stringify(record));
  localStorage.removeItem(PASSKEY_KEY);
  if (account.phrase) resetAccountBook(account);
  else clearAccountBook();
  const opened = await vaultCall("unlock", {
    privateKey: account.privateKey,
    phrase: account.phrase || "",
    accountIndex: account.accountIndex || 0,
  });
  account.privateKey = "";
  account.evmKey = "";
  account.phrase = "";
  startSession(opened);
  pendingAccount = null;
  $("new-key").value = "";
  showOpen();
  await refreshWallet();
}

function forgetWallet() {
  const ok = window.confirm(
    "Forget this wallet in Hog? The coins stay on the chain. You will need the private key to open them again.",
  );
  if (!ok) return;
  for (const origin of Object.keys(readSites())) {
    desktopCommand(`dapp-emit:${JSON.stringify({ origin, event: "accountsChanged", payload: [] })}`);
  }
  localStorage.removeItem(SITES_KEY);
  localStorage.removeItem(STORE);
  localStorage.removeItem(PASSKEY_KEY);
  clearAccountBook();
  dropSession();
  finishDapp(false);
  setSetupError("");
  showSetup();
}

async function copyAddress(label, restore) {
  const value = activeAddress();
  if (!session || !value) return;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  label.textContent = "Copied";
  setTimeout(() => {
    if (session) label.textContent = restore();
  }, 1200);
}

function onShortcut(event) {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === "t") {
    event.preventDefault();
    createTab();
    addressInput.focus();
  } else if (key === "w") {
    event.preventDefault();
    closeTab(activeId);
  } else if (key === "l") {
    event.preventDefault();
    addressInput.focus();
    addressInput.select();
  } else if (key === "d" && !event.shiftKey) {
    event.preventDefault();
    toggleBookmark();
  } else if (key === "o" && event.shiftKey) {
    event.preventDefault();
    showBookmarksView();
  } else if (key === "h") {
    event.preventDefault();
    togglePopover("history-panel", "history-btn");
  } else if (key === "tab") {
    event.preventDefault();
    cycleTab(event.shiftKey ? -1 : 1);
  } else if (key === "+" || key === "=") {
    event.preventDefault();
    setZoom((activeTab()?.zoom || 1) + 0.1);
  } else if (key === "-" || key === "_") {
    event.preventDefault();
    setZoom((activeTab()?.zoom || 1) - 0.1);
  } else if (key === "0") {
    event.preventDefault();
    setZoom(1);
  }
}

function desktopCommand(command) {
  const handlers = window.webkit && window.webkit.messageHandlers;
  if (handlers && handlers.hogwin) handlers.hogwin.postMessage(command);
}

let lastViewCommand = "";

// The page webview covers #view on every site. A menu that drops into that
// hole is drawn again inside the page, or the site hides it.
const PAGE_MENUS = [
  { id: "suggestions", kind: "suggestions" },
  { id: "history-panel", kind: "history" },
  { id: "settings-menu", kind: "settings" },
  { id: "page-menu", kind: "page" },
];

function openMenuElements() {
  return PAGE_MENUS
    .map((entry) => ({ ...entry, el: $(entry.id) }))
    .filter((entry) => entry.el && !entry.el.hidden);
}

let lastMenuCommand = "";

function menuItems(kind) {
  if (kind === "history") {
    const buttons = [...$("history-list").querySelectorAll("button")];
    if (!buttons.length) {
      const note = $("history-list").textContent.trim() || "No pages yet.";
      return [{ title: note, sub: "", inert: true }];
    }
    return buttons.map((button) => ({
      title: button.querySelector("span")?.textContent || "",
      sub: button.querySelector("small")?.textContent || "",
    }));
  }
  if (kind === "page") {
    return [...$("page-menu").querySelectorAll("[role=menuitem]")].map((button) => ({
      title: button.querySelector("span")?.textContent || "",
      sub: button.querySelector("small")?.textContent || "",
    }));
  }
  if (kind === "settings") {
    return [...$("settings-menu").querySelectorAll("[data-settings]")].map((button) => ({
      title: button.querySelector("span")?.textContent || "",
      sub: button.querySelector("small")?.textContent || "",
      accent: button.dataset.settings === "files" || button.dataset.settings === "tailscale" || button.dataset.settings === "explorer" || button.dataset.settings === "hogs"
        ? "flare"
        : button.dataset.settings === "general"
          ? "gold"
          : "amber",
      current: button.getAttribute("aria-current") === "page",
    }));
  }
  return [...$("suggestions").querySelectorAll("button")].map((button) => ({
    title: button.querySelector("span")?.textContent || "",
    sub: button.querySelector("small")?.textContent || "",
  }));
}

function publishMenu() {
  if (!desktopOn()) return;
  const open = nativePageUp() ? openMenuElements() : [];
  if (!open.length) {
    if (lastMenuCommand === "menu:hide") return;
    lastMenuCommand = "menu:hide";
    desktopCommand(lastMenuCommand);
    return;
  }
  const page = $("view").getBoundingClientRect();
  const menus = open.map((entry) => {
    const rect = entry.el.getBoundingClientRect();
    return {
      kind: entry.kind,
      x: Math.round(rect.left - page.left),
      y: Math.round(rect.top - page.top),
      w: Math.round(rect.width),
      h: Math.round(rect.height),
      items: menuItems(entry.kind),
    };
  }).filter((menu) => menu.w > 2 && menu.h > 2 && menu.y + menu.h > 0);
  const command = menus.length ? `menu:${JSON.stringify({ menus })}` : "menu:hide";
  if (command === lastMenuCommand) return;
  lastMenuCommand = command;
  desktopCommand(command);
}

window.__hogMenuDismiss = () => {
  hideSuggestions();
  closePopovers();
};
window.__hogMenuClear = () => {
  $("clear-history").click();
};
window.__hogMenuActivate = (kind, index) => {
  if (kind === "settings") {
    const button = document.querySelectorAll("#settings-menu [data-settings]")[index];
    button?.click();
    return;
  }
  if (kind === "page") {
    $("page-menu")?.querySelectorAll("[role=menuitem]")[index]?.click();
    return;
  }
  const root = document.getElementById(kind === "history" ? "history-list" : "suggestions");
  const button = root?.querySelectorAll("button")[index];
  if (!button) return;
  if (kind === "suggestions") {
    button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    return;
  }
  button.click();
};

function reportView(showPage) {
  if (!desktopOn()) return;
  const rect = $("view").getBoundingClientRect();
  let left = Math.max(0, Math.round(rect.left));
  let top = Math.max(0, Math.round(rect.top));
  let right = Math.max(0, Math.round(window.innerWidth - rect.right));
  let bottom = Math.max(0, Math.round(window.innerHeight - rect.bottom));
  const tab = activeTab();
  const show = showPage === true && isNativeTab(tab) && tab.url && !tab.status;
  const command = `view:${left}:${top}:${right}:${bottom}:${show ? 1 : 0}:${show ? tab.id : ""}`;
  if (command !== lastViewCommand) {
    lastViewCommand = command;
    desktopCommand(command);
  }
  publishEdges();
  publishMenu();
}

function syncPageView() {
  if (!desktopOn()) return;
  const tab = activeTab();
  const show = Boolean(tab && isNativeTab(tab) && tab.url && !tab.status && pageSurfaceClear());
  reportView(show);
  requestAnimationFrame(() => reportView(show));
}

function trackView() {
  if (!desktopOn()) return;
  const start = performance.now();
  const step = (now) => {
    const tab = activeTab();
    reportView(Boolean(tab && isNativeTab(tab) && tab.url && !tab.status && pageSurfaceClear()));
    if (now - start < 280) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

window.__hogPage = onPageMessage;

function reportGrip() {
  const grip = $("win-drag");
  if (!grip || grip.hidden) return;
  const rect = grip.getBoundingClientRect();
  desktopCommand(`grip:${Math.round(rect.x)}:${Math.round(rect.y)}:${Math.round(rect.width)}:${Math.round(rect.height)}`);
}

function bindDesktop() {
  if (!window.__hogDesktop) return;
  $("win-drag").hidden = false;
  $("winctl").hidden = false;
  $("win-min").addEventListener("click", () => desktopCommand("min"));
  $("win-max").addEventListener("click", () => desktopCommand("max"));
  $("win-close").addEventListener("click", () => desktopCommand("close"));
  $("resize-frame").hidden = false;
  reportGrip();
  window.addEventListener("resize", () => {
    reportGrip();
    hideEdgePill();
    trackView();
  });
  wallet.addEventListener("transitionend", () => trackView());
  document.querySelector(".pane")?.addEventListener("transitionend", () => trackView());
  $("tabbar").addEventListener("transitionend", (event) => {
    if (event.target === $("tabbar") && event.propertyName === "width") trackView();
  });
}

function readSites() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SITES_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeSites(sites) {
  localStorage.setItem(SITES_KEY, JSON.stringify(sites));
}

function siteRecord(origin) {
  const row = readSites()[origin];
  const fallback = selectedChain() === "hemi" ? "0xa867" : "0x1";
  if (!row || typeof row !== "object") return { chain: fallback, connected: false };
  return { chain: CHAINS[row.chain] ? row.chain : "0x1", connected: !!row.connected };
}

function applyWalletChainToSites() {
  const key = CHAIN_VIEW[selectedChain()].chainKey;
  if (!key) return;
  const sites = readSites();
  let changed = false;
  for (const origin of Object.keys(sites)) {
    const row = sites[origin];
    if (!row || !row.connected || row.chain === key) continue;
    sites[origin] = { ...row, chain: key };
    emitDapp(origin, "chainChanged", key);
    changed = true;
  }
  if (changed) writeSites(sites);
}

function renderSites() {
  const list = $("site-list");
  const empty = $("site-empty");
  const sites = readSites();
  list.replaceChildren();
  const origins = Object.keys(sites).filter((origin) => sites[origin] && sites[origin].connected);
  empty.hidden = origins.length > 0;
  $("site-address").textContent = session && session.evmAddress ? session.evmAddress : "";
  for (const origin of origins) {
    const row = document.createElement("li");
    const name = document.createElement("span");
    const chain = CHAINS[sites[origin].chain];
    name.textContent = `${origin.replace(/^https?:\/\//, "")} · ${chain ? chain.name : "Ethereum"}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tiny";
    button.dataset.origin = origin;
    button.textContent = "Disconnect";
    row.append(name, button);
    list.append(row);
  }
}

function disconnectSite(origin) {
  const sites = readSites();
  if (sites[origin]) sites[origin].connected = false;
  writeSites(sites);
  renderSites();
  desktopCommand(`dapp-emit:${JSON.stringify({ origin, event: "accountsChanged", payload: [] })}`);
}

let dappWait = null;
const dappQueue = [];
let dappBusy = false;

function askDapp(prompt) {
  return new Promise((resolve) => {
    dappWait = resolve;
    $("dapp-title").textContent = prompt.title;
    $("dapp-origin").textContent = prompt.body;
    const lines = $("dapp-lines");
    lines.replaceChildren();
    for (const line of prompt.lines || []) {
      const row = document.createElement("div");
      const label = document.createElement("span");
      const value = document.createElement("b");
      label.textContent = line.label;
      value.textContent = line.value;
      row.append(label, value);
      lines.append(row);
    }
    $("dapp-sure").checked = false;
    $("dapp-sure-row").hidden = !prompt.sure;
    $("dapp-ok").textContent = prompt.confirm || "Approve";
    $("dapp-ok").disabled = !!prompt.sure;
    $("dapp-sheet").hidden = false;
    if (wallet.classList.contains("is-hidden")) setWalletOpen(true);
  });
}

function finishDapp(ok) {
  const resolve = dappWait;
  dappWait = null;
  $("dapp-sheet").hidden = true;
  if (resolve) resolve(!!ok);
}

function replyDapp(request, ok, payload) {
  desktopCommand(`dapp-reply:${JSON.stringify({
    tab: request.tab,
    id: request.id,
    ok: !!ok,
    payload,
  })}`);
}

function emitDapp(origin, event, payload) {
  desktopCommand(`dapp-emit:${JSON.stringify({ origin, event, payload })}`);
}

async function handleDapp(request) {
  if (!request || typeof request.origin !== "string" || typeof request.method !== "string") return;
  if (!session) {
    if (wallet.classList.contains("is-hidden")) setWalletOpen(true);
    replyDapp(request, false, { code: 4100, message: "Unlock the wallet first." });
    return;
  }
  if (!session.evmAddress) {
    if (wallet.classList.contains("is-hidden")) setWalletOpen(true);
    replyDapp(request, false, { code: 4100, message: "Ethereum needs a recovery phrase." });
    return;
  }
  const record = siteRecord(request.origin);
  try {
    const answer = await answerDappRequest({
      method: request.method,
      params: request.params,
      origin: request.origin,
      address: session.evmAddress,
      signer: hogSigner,
      chain: record.chain,
      connected: record.connected,
      ask: askDapp,
    });
    const sites = readSites();
    const next = sites[request.origin] && typeof sites[request.origin] === "object" ? sites[request.origin] : {};
    if (answer.chainKey && CHAINS[answer.chainKey]) next.chain = answer.chainKey;
    if (answer.connect) next.connected = true;
    if (answer.disconnect) next.connected = false;
    if (answer.connect || answer.disconnect || answer.chainKey) {
      sites[request.origin] = next;
      writeSites(sites);
    }
    if (answer.connect) {
      emitDapp(request.origin, "accountsChanged", [session.evmAddress]);
      emitDapp(request.origin, "chainChanged", next.chain || record.chain);
    } else if (answer.disconnect) {
      emitDapp(request.origin, "accountsChanged", []);
    } else if (answer.chainKey && answer.chainKey !== record.chain) {
      emitDapp(request.origin, "chainChanged", answer.chainKey);
    }
    if (answer.chainKey === "0x1" || answer.chainKey === "0xa867") {
      const next = answer.chainKey === "0xa867" ? "hemi" : "ethereum";
      if (networkSelect.value !== next) {
        networkSelect.value = next;
        localStorage.setItem(CHAIN_KEY, next);
        balance = null;
        syncNetworkActions();
        paintChain();
        refreshWallet();
      }
    }
    replyDapp(request, true, answer.result);
  } catch (error) {
    const code = error instanceof DappError ? error.code : -32603;
    const message = error && error.message ? error.message : "Request failed";
    replyDapp(request, false, { code, message });
  }
}

function pumpDapp() {
  if (dappBusy) return;
  const request = dappQueue.shift();
  if (!request) return;
  dappBusy = true;
  handleDapp(request).finally(() => {
    dappBusy = false;
    pumpDapp();
  });
}

window.__hogDappAsk = (request) => {
  if (dappQueue.length > 8) {
    replyDapp(request, false, { code: 4001, message: "Too many requests." });
    return;
  }
  dappQueue.push(request);
  pumpDapp();
};

function bind() {
  $("omnibox").addEventListener("submit", (event) => {
    event.preventDefault();
    hideSuggestions();
    openUrl(addressInput.value);
  });
  addressInput.addEventListener("input", () => showSuggestions(addressInput.value));
  addressInput.addEventListener("focus", () => showSuggestions(addressInput.value));
  addressInput.addEventListener("blur", () => setTimeout(hideSuggestions, 200));
  $("back").addEventListener("click", goBack);
  $("forward").addEventListener("click", goForward);
  $("reload").addEventListener("click", () => {
    const tab = activeTab();
    if (!tab?.url) return;
    if (isNativeTab(tab)) {
      desktopCommand(`reload:${tab.id}`);
      return;
    }
    if (tab.kind === "node" && nodeFrame.getAttribute("src")) nodeFrame.src = "about:blank";
    openUrl(tab.url, { push: false, method: tab.method, fields: tab.fields });
  });
  $("stop").addEventListener("click", () => {
    const tab = activeTab();
    if (!tab) return;
    if (isNativeTab(tab)) {
      tab.loading = false;
      desktopCommand(`stop:${tab.id}`);
      updateNav();
      return;
    }
    abortLoad(tab.id);
  });
  $("home-btn").addEventListener("click", () => showSettingsPage("general"));
  $("world-btn").addEventListener("click", () => goHome());
  $("page-menu-btn").addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = $("page-menu");
    const willOpen = menu.hidden;
    closePopovers();
    menu.hidden = !willOpen;
    $("page-menu-btn").setAttribute("aria-expanded", willOpen ? "true" : "false");
    syncPageView();
  });
  $("new-tab").addEventListener("click", () => {
    createTab();
    addressInput.focus();
  });
  $("isolate-tab").addEventListener("click", () => {
    createTab({ isolated: true });
    addressInput.focus();
  });
  $("star").addEventListener("click", toggleBookmark);
  bindBookmarks();
  $("zoom-btn").addEventListener("click", () => {
    setZoom(1);
    closePopovers();
  });
  $("shields").addEventListener("click", () => togglePopover("shields-panel", "shields"));
  $("history-btn").addEventListener("click", () => togglePopover("history-panel", "history-btn"));
  $("settings-btn").addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = $("settings-menu");
    const willOpen = menu.hidden;
    closePopovers();
    menu.hidden = !willOpen;
    $("settings-btn").setAttribute("aria-expanded", willOpen ? "true" : "false");
    syncPageView();
  });
  $("settings-menu").addEventListener("click", (event) => {
    const button = event.target.closest("[data-settings]");
    if (!button) return;
    event.stopPropagation();
    if (button.dataset.settings === "bookmarks") {
      showBookmarksView();
      return;
    }
    showSettingsPage(button.dataset.settings);
  });
  const settingsNav = $("settings-nav");
  if (settingsNav) {
    settingsNav.addEventListener("click", (event) => {
      const button = event.target.closest("[data-settings]");
      if (!button) return;
      showSettingsPage(button.dataset.settings);
    });
    settingsNav.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const buttons = [...settingsNav.querySelectorAll("[data-settings]")].filter((button) => !button.hidden);
      const index = buttons.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      const next = event.key === "ArrowDown"
        ? buttons[(index + 1) % buttons.length]
        : buttons[(index - 1 + buttons.length) % buttons.length];
      next.focus();
    });
  }
  document.querySelectorAll("#home [data-settings]").forEach((button) => {
    button.addEventListener("click", () => showSettingsPage(button.dataset.settings));
  });
  bindFilesSettings();
  bindSambaCard();
  bindBzminerPanel();
  bindLocalAi();
  restoreAccordions();
  document.querySelectorAll("[data-launch]").forEach((button) => {
    button.addEventListener("click", () => {
      const kind = button.dataset.launch;
      if (kind === "wireguard") {
        fillLaunch(kind, button.dataset.image, "Command for a separate WireGuard container. Run loads the kernel module on this computer when it can. This does not change hog-ubuntu.", {
          vpn: true,
          ports: [{ bind: "", host: "51820", dest: "51820", proto: "udp" }],
          command: [],
          env: ["PUID=1000", "PGID=1000", "TZ=Etc/UTC", "SERVERURL=auto", "SERVERPORT=51820", "PEERS=1", "PEERDNS=auto", "LOG_CONFS=true", "ALLOWEDIPS=0.0.0.0/0"],
          sysctls: ["net.ipv4.conf.all.src_valid_mark=1", "net.ipv4.ip_forward=1"],
        });
        return;
      }
      if (kind === "cartesi-db") {
        fillLaunch(kind, button.dataset.image, "Database for cartesi-bridge. It already names bridge-v2-r10. Start this and wait until it is running, then start cartesi-bridge. It listens on this computer only, port 5433. This does not change the VPS.", {
          ports: [{ bind: "127.0.0.1", host: "5433", dest: "5432", proto: "tcp" }],
          command: [],
          env: ["POSTGRES_PASSWORD=password", "POSTGRES_DB=rollupsdb"],
        });
        return;
      }
      if (kind === "cartesi-bridge") {
        fillLaunch(kind, button.dataset.image, "Follows bridge-v2-r10 on the public chain and does not submit claims. Start Cartesi database first. This does not change the VPS node.", {
          ports: [
            { bind: "127.0.0.1", host: "10011", dest: "10011", proto: "tcp" },
            { bind: "127.0.0.1", host: "10012", dest: "10012", proto: "tcp" },
          ],
          command: ["cartesi-rollups-node"],
          env: [
            "CARTESI_BLOCKCHAIN_HTTP_ENDPOINT=https://cartesi-bridge.duckdns.org/rpc",
            "CARTESI_BLOCKCHAIN_ID=31337",
            "CARTESI_BLOCKCHAIN_DEFAULT_BLOCK=latest",
            "CARTESI_FEATURE_CLAIM_SUBMISSION_ENABLED=false",
            "CARTESI_FEATURE_INPUT_READER_ENABLED=true",
            "CARTESI_FEATURE_INSPECT_ENABLED=true",
            "CARTESI_FEATURE_JSONRPC_API_ENABLED=true",
            "CARTESI_LOG_LEVEL=info",
            "CARTESI_CONTRACTS_INPUT_BOX_ADDRESS=0x346B3df038FE9f8380071eC6514D5a83aD143939",
            "CARTESI_CONTRACTS_SELF_HOSTED_APPLICATION_FACTORY_ADDRESS=0x6145C5996a71a379E030aEb0440df79D60833418",
            "CARTESI_DATABASE_CONNECTION=postgres://postgres:password@host.docker.internal:5433/rollupsdb",
            "CARTESI_SNAPSHOTS_DIR=/var/lib/cartesi-rollups-node/snapshots",
          ],
        });
        return;
      }
      if (kind === "tailscale") {
        const existing = (lastContainerItems || []).find((item) => item && item.name === "tailscale");
        const preferEngine = runtimeOk("engine") && (!existing || existing.runtime === "engine");
        const runtime = preferEngine ? "engine" : "desktop";
        fillLaunch(kind, button.dataset.image, preferEngine
          ? "In Docker, click Tailscale, then Run. Docker Engine is selected so Tailscale can use this computer's network and your phone can usually connect directly. Open the running tailscale container, press Sign in, and approve hog as an exit node. State stays in a Docker volume so login survives a recreate on the same runtime."
          : "In Docker, click Tailscale, then Run. Open the running tailscale container, press Sign in, open the link, and finish login. Approve hog as an exit node in the Tailscale admin page. State stays in a Docker volume so login survives a recreate on the same runtime.", {
          vpn: true,
          ports: [],
          command: [],
          env: ["TS_HOSTNAME=hog", "TS_USERSPACE=false", "TS_AUTH_ONCE=true", "TS_STATE_DIR=/var/lib/tailscale", "TS_EXTRA_ARGS=--advertise-exit-node", "TS_BOOT_TIMEOUT=10m", "TS_DEBUG_FIREWALL_MODE=nftables"],
          sysctls: preferEngine ? [] : ["net.ipv4.ip_forward=1", "net.ipv4.conf.all.src_valid_mark=1", "net.ipv6.conf.all.forwarding=1"],
          network: preferEngine ? "host" : "hog-tailscale",
          runtime,
        });
        return;
      }
      if (kind === "bzminer") {
        openBzminerPanel();
        return;
      }
      if (kind === "jellyfin") {
        fillLaunch(kind, button.dataset.image, "Click Jellyfin, then Run. That creates the empty folder ~/hog-shares and attaches it inside Jellyfin at /media. Use GPU acceleration (NVIDIA) on this page for NVENC.", {
          ports: [{ bind: "127.0.0.1", host: "8096", dest: "8096", proto: "tcp" }],
          command: [],
        });
        return;
      }
      fillLaunch(kind, button.dataset.image, `Command for ${button.dataset.image} as ${kind}. Add a port or the VPN interface, then Run.`);
    });
  });
  if ($("container-command") && !$("container-command").value.trim()) {
    fillLaunch("ubuntu", "ubuntu:24.04", "");
  }
  $("container-command").addEventListener("input", syncLaunchButtons);
  $("add-port").addEventListener("click", () => {
    const spec = readLaunch($("container-command").value);
    if (!spec) {
      $("container-error").textContent = "Start from one of the image buttons, then add a port.";
      return;
    }
    const num = (value) => {
      if (!/^\d+$/.test(value)) return "";
      const number = Number(value);
      if (!Number.isInteger(number) || number < 1 || number > 65535) return "";
      return String(number);
    };
    const host = num($("port-host").value.trim());
    const dest = num($("port-dest").value.trim());
    const proto = $("port-proto").value === "udp" ? "udp" : "tcp";
    if (!host || !dest) {
      $("container-error").textContent = "Use a port from 1 to 65535.";
      return;
    }
    if (spec.ports.length >= 8) {
      $("container-error").textContent = "Eight ports is the limit.";
      return;
    }
    if (spec.ports.some((port) => !port.bind && port.host === host && port.dest === dest && port.proto === proto)) {
      $("container-error").textContent = "That port is already in the command.";
      return;
    }
    spec.ports.push({ bind: "", host, dest, proto });
    paintLaunch(spec, `Added ${host}:${dest}/${proto}. Run starts a new container. Recreate replaces one that already exists.`);
  });
  $("vpn-toggle").addEventListener("click", () => {
    const spec = readLaunch($("container-command").value);
    if (!spec) {
      $("container-error").textContent = "Start from one of the image buttons, then add the VPN interface.";
      return;
    }
    spec.vpn = !spec.vpn;
    paintLaunch(
      spec,
      spec.vpn ? "VPN interface adds NET_ADMIN and /dev/net/tun. It does not load a kernel module." : "",
    );
  });
  $("run-command").addEventListener("click", () => sendLaunch(false));
  $("recreate-command").addEventListener("click", () => sendLaunch(true));
  $("load-wireguard").addEventListener("click", () => {
    const button = $("load-wireguard");
    button.dataset.busy = "1";
    button.disabled = true;
    button.textContent = "Waiting for approval…";
    $("container-error").textContent = "";
    $("container-status").textContent = "Approve sudo modprobe wireguard in the password prompt.";
    desktopCommand("containers:modprobe");
  });
  $("endpoint-lan").addEventListener("click", () => sendEndpoint("lan"));
  $("endpoint-public").addEventListener("click", () => sendEndpoint("public"));
  $("tailscale-up").addEventListener("click", () => {
    const button = $("tailscale-up");
    button.dataset.busy = "1";
    button.disabled = true;
    button.textContent = "Waiting for the link…";
    const error = $("tailscale-error");
    const auth = $("tailscale-auth");
    if (error) error.textContent = "";
    if (auth) auth.textContent = "Signing in to Tailscale. The link appears here. Open it before the wait ends.";
    $("container-error").textContent = "";
    $("container-status").textContent = "Signing in to Tailscale. The link appears here. Open it before the wait ends.";
    desktopCommand("containers:tailscale-up");
  });
  $("tailscale-login-link").addEventListener("click", () => {
    openTailscaleUrl($("tailscale-login-link").dataset.url || "");
  });

  $("hog-update-check").addEventListener("click", () => {
    const button = $("hog-update-check");
    if (!button || button.dataset.busy === "1") return;
    button.dataset.busy = "1";
    button.disabled = true;
    const error = $("hog-update-error");
    const status = $("hog-update-status");
    if (error) error.textContent = "";
    if (status) status.textContent = "Checking GitHub for a newer Hog release…";
    desktopCommand("containers:update-check-now");
  });
  $("hog-update-install").addEventListener("click", () => {
    const button = $("hog-update-install");
    if (!button || button.hidden || button.dataset.busy === "1") return;
    button.dataset.busy = "1";
    button.disabled = true;
    const check = $("hog-update-check");
    if (check) check.disabled = true;
    const error = $("hog-update-error");
    const status = $("hog-update-status");
    if (error) error.textContent = "";
    if (status) status.textContent = "Downloading and verifying the update…";
    desktopCommand("containers:update-install");
  });
  $("hog-update-restart").addEventListener("click", () => {
    const button = $("hog-update-restart");
    if (!button || button.hidden) return;
    button.disabled = true;
    const status = $("hog-update-status");
    if (status) status.textContent = "Restarting Hog…";
    desktopCommand("containers:update-restart");
  });
  $("hog-update-link").addEventListener("click", (event) => {
    event.preventDefault();
    const link = $("hog-update-link");
    openHogRelease(link && link.getAttribute("href"));
  });

  $("default-browser-toggle").addEventListener("click", () => {
    const button = $("default-browser-toggle");
    if (!button || button.dataset.busy === "1") return;
    const on = button.getAttribute("aria-pressed") === "true";
    button.dataset.busy = "1";
    button.disabled = true;
    const status = $("default-browser-status");
    const error = $("default-browser-error");
    if (error) error.textContent = "";
    if (status) {
      status.textContent = on
        ? "Restoring the previous default browser…"
        : "Setting Hog as the default browser…";
    }
    desktopCommand(on ? "containers:browser-default-clear" : "containers:browser-default-set");
  });

  $("jellyfin-gpu-toggle").addEventListener("click", () => {
    const button = $("jellyfin-gpu-toggle");
    if (!button || button.dataset.busy === "1") return;
    const on = button.getAttribute("aria-pressed") === "true";
    const message = on
      ? "Turn off GPU acceleration? Jellyfin stays on Docker Engine, but without the NVIDIA GPU. Use the runtime control if you want to move it to Docker Desktop. Desktop settings stay on Docker Desktop's volumes."
      : "Move Jellyfin onto Docker Engine with the NVIDIA GPU? Login and libraries from Docker Desktop do not carry over; this engine has its own config volume. ~/hog-shares stays the same.";
    if (!window.confirm(message)) return;
    button.dataset.busy = "1";
    button.disabled = true;
    const status = $("jellyfin-gpu-status");
    const error = $("jellyfin-gpu-error");
    if (error) error.textContent = "";
    if (status) {
      status.textContent = on
        ? "Turning off GPU acceleration…"
        : "Starting Jellyfin with the NVIDIA GPU…";
    }
    desktopCommand(on ? "containers:jellyfin-gpu-clear" : "containers:jellyfin-gpu-set");
  });

  $("jellyfin-gpu-install").addEventListener("click", () => {
    const button = $("jellyfin-gpu-install");
    if (!button || button.dataset.busy === "1") return;
    if (button.dataset.platform === "windows" && !window.confirm(button.dataset.confirm || "Install the NVIDIA Container Toolkit in Ubuntu?")) return;
    button.dataset.busy = "1";
    button.disabled = true;
    button.textContent = button.dataset.platform === "windows" ? "Installing…" : "Waiting for approval…";
    const status = $("jellyfin-gpu-status");
    const error = $("jellyfin-gpu-error");
    const log = $("jellyfin-gpu-install-log");
    if (error) error.textContent = "";
    if (log) {
      log.hidden = true;
      log.textContent = "";
    }
    if (status) {
      status.textContent = button.dataset.platform === "windows"
        ? (button.dataset.status || "Installing the NVIDIA Container Toolkit in Ubuntu. Docker Desktop and Salad are not changed.")
        : "Ubuntu will ask for your password. Hog is installing the NVIDIA Container Toolkit and configuring Docker Engine. Docker Desktop is not changed.";
    }
    desktopCommand("containers:jellyfin-gpu-install");
  });

  const bindRuntime = (id, side, kind) => {
    const button = $(id);
    if (!button) return;
    button.addEventListener("click", () => {
      if (kind === "launch") {
        if (!runtimeOk(side)) return;
        const spec = readLaunch($("container-command")?.value || "");
        if (spec && spec.name && lastContainerItems.some((item) => item && item.name === spec.name)) {
          const label = side === "engine" ? "Docker Engine" : "Docker Desktop";
          const ok = window.confirm(`Move ${spec.name} to ${label}? Hog stops and removes it on the current runtime, then starts it again on ${label}. Login, libraries, and other files kept in that runtime's Docker volumes do not carry over.`);
          if (!ok) return;
          $("container-status").textContent = `Moving ${spec.name} to ${label}…`;
          desktopCommand(`containers:runtime-set:${spec.name}:${side}`);
        }
        setLaunchRuntime(side);
      } else {
        if (!runtimeOk(side)) return;
        requestNetworks(side);
      }
    });
  };
  bindRuntime("runtime-engine", "engine", "launch");
  bindRuntime("runtime-desktop", "desktop", "launch");
  bindRuntime("network-runtime-engine", "engine", "networks");
  bindRuntime("network-runtime-desktop", "desktop", "networks");
  const driver = $("network-driver");
  if (driver) {
    driver.addEventListener("change", () => {
      const row = $("network-parent-row");
      if (row) row.hidden = driver.value === "bridge";
    });
  }
  const form = $("network-create-form");
  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const body = {
        runtime: networkRuntime,
        name: ($("network-name")?.value || "").trim(),
        driver: $("network-driver")?.value || "bridge",
        subnet: ($("network-subnet")?.value || "").trim(),
        gateway: ($("network-gateway")?.value || "").trim(),
        parent: ($("network-parent")?.value || "").trim(),
        internal: Boolean($("network-internal")?.checked),
      };
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(body.name) || ["bridge", "host", "none"].includes(body.name)) {
        const error = $("network-error");
        if (error) error.textContent = "Use a plain network name. Built-in names such as bridge, host, and none cannot be created.";
        return;
      }
      if (!["bridge", "macvlan", "ipvlan"].includes(body.driver)) {
        const error = $("network-error");
        if (error) error.textContent = "Use the bridge, macvlan, or ipvlan driver.";
        return;
      }
      if (body.subnet && !/^((?:\d{1,3}\.){3}\d{1,3}|[0-9a-fA-F:]+)\/\d{1,3}$/.test(body.subnet)) {
        const error = $("network-error");
        if (error) error.textContent = "Use a subnet like 172.28.0.0/16.";
        return;
      }
      desktopCommand(`containers:network-create:${JSON.stringify(body)}`);
    });
  }
  const sendNetworkMembership = (action) => {
    const container = $("network-container")?.value || "";
    const network = $("network-attach-name")?.value || "";
    if (!container || !network) return;
    if (action === "connect") {
      desktopCommand(`containers:network-connect:${networkRuntime}:${network}:${container}`);
    } else {
      desktopCommand(`containers:network-disconnect:${networkRuntime}:${network}:${container}`);
    }
  };
  const connectBtn = $("network-connect");
  if (connectBtn) connectBtn.addEventListener("click", () => sendNetworkMembership("connect"));
  const disconnectBtn = $("network-disconnect");
  if (disconnectBtn) disconnectBtn.addEventListener("click", () => sendNetworkMembership("disconnect"));

  $("share-computer").addEventListener("click", () => {
    const form = $("share-name-form");
    form.hidden = false;
    $("share-name").focus();
  });
  $("share-network").addEventListener("click", () => {
    $("container-error").textContent = "";
    $("container-status").textContent = "Choose a folder on this computer.";
    desktopCommand("containers:share-pick");
  });
  $("share-name-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("share-name").value.trim().toLowerCase();
    if (!/^[a-z][a-z0-9-]{0,24}$/.test(name)) {
      $("container-error").textContent = "Use a short name like photos.";
      return;
    }
    $("container-error").textContent = "";
    $("container-status").textContent = `Creating ${name}…`;
    desktopCommand(`containers:share-computer:${name}`);
  });
  $("share-publish").addEventListener("click", () => {
    const button = $("share-publish");
    button.dataset.busy = "1";
    button.disabled = true;
    $("container-error").textContent = "";
    $("container-status").textContent = "Publishing folders to the phone…";
    desktopCommand("containers:share-publish");
  });
  $("media-crumb").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-media-path]");
    if (!button) return;
    openMedia(button.dataset.mediaPath || "");
  });
  $("media-list").addEventListener("click", (event) => {
    const open = event.target.closest("button[data-open-path]");
    if (open) {
      openMedia(open.dataset.openPath || "");
      return;
    }
    const remove = event.target.closest("button[data-remove-path]");
    if (!remove || !mediaNameOk(remove.dataset.removeName)) return;
    const folder = remove.dataset.removeKind === "folder";
    const message = folder
      ? `Remove ${remove.dataset.removeName} from the library? This deletes that folder${remove.dataset.removeShared === "1" ? " and stops the phone link" : ""}.`
      : `Remove ${remove.dataset.removeName} from the library? The original file on this computer stays.`;
    if (!window.confirm(message)) return;
    const status = $("media-status");
    if (status) status.textContent = `Removing ${remove.dataset.removeName}…`;
    desktopCommand(`containers:media-remove:${remove.dataset.removePath}`);
  });
  $("media-add").addEventListener("click", () => {
    const status = $("media-status");
    if (status) status.textContent = "Choose files to add.";
    desktopCommand("containers:media-pick");
  });
  $("media-add-folder").addEventListener("click", () => {
    const status = $("media-status");
    if (status) status.textContent = "Choose a folder to add.";
    desktopCommand("containers:media-pick-folder");
  });
  $("media-new-folder").addEventListener("click", () => {
    const form = $("media-folder-form");
    form.hidden = false;
    $("media-folder-name").focus();
    updateDropHint(mediaCwd);
  });
  $("media-folder-name").addEventListener("input", () => updateDropHint(mediaCwd));
  $("media-folder-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("media-folder-name");
    const name = input.value.trim();
    const status = $("media-status");
    if (!mediaNameOk(name)) {
      if (status) status.textContent = "Use a folder name without slashes.";
      return;
    }
    const next = mediaCwd ? `${mediaCwd}/${name}` : name;
    if (status) status.textContent = `Creating ${name}…`;
    desktopCommand(`containers:media-mkdir:${next}`);
    $("media-folder-form").hidden = true;
    input.value = "";
    updateDropHint(mediaCwd);
  });
  $("browser-settings").addEventListener("scroll", reportShareDrop);
  window.addEventListener("resize", reportShareDrop);
  $("jellyfin-copy").addEventListener("click", async () => {
    const url = $("jellyfin-copy").dataset.url || "";
    if (!tailnetHttp(url, "8096")) return;
    try {
      await navigator.clipboard.writeText(url);
      $("jellyfin-copy").textContent = "Copied";
    } catch {
      $("jellyfin-copy").textContent = "Select the address";
    }
  });
  $("share-enable").addEventListener("click", () => {
    openTailscaleUrl($("share-enable").dataset.url || "");
  });
  $("exit-node-admin").addEventListener("click", () => {
    openTailscaleUrl("https://login.tailscale.com/admin/machines");
  });
  window.addEventListener("resize", () => {
    const tab = activeTab();
    const session = tab && shells.get(tab.id);
    if (session && !$("shell-view").hidden) session.fit.fit();
  });
  $("start-docker").addEventListener("click", () => {
    const button = $("start-docker");
    button.disabled = true;
    button.textContent = "Starting…";
    $("docker-state").textContent = "Starting Docker Desktop. This can take a minute.";
    setStatusPill("docker-pill", "Starting", "warn");
    $("container-error").textContent = "";
    desktopCommand("containers:engine-start");
  });
  const bindDockerInstall = (id, action, confirmText, waiting) => {
    const button = $(id);
    if (!button) return;
    button.dataset.confirm = confirmText;
    button.dataset.waiting = waiting;
    button.dataset.logWait = "Waiting for Ubuntu's password dialog…\nThe installer output will appear here.\n";
    button.addEventListener("click", () => {
      if (button.dataset.busy === "1") return;
      if (!window.confirm(button.dataset.confirm || confirmText)) return;
      button.dataset.busy = "1";
      button.disabled = true;
      button.textContent = "Waiting for approval…";
      const row = $("docker-install-row");
      if (row) row.hidden = false;
      const error = $("container-error");
      const log = $("docker-install-log");
      if (error) error.textContent = "";
      if (log) {
        log.hidden = false;
        log.textContent = button.dataset.logWait || "Waiting for Ubuntu's password dialog…\nThe installer output will appear here.\n";
      }
      $("docker-state").textContent = button.dataset.waiting || waiting;
      setStatusPill("docker-pill", "Installing", "warn");
      desktopCommand(action);
    });
  };
  bindDockerInstall(
    "docker-wsl-install",
    "containers:docker-wsl-install",
    "Install WSL on Windows? Hog enables the Windows Subsystem for Linux without adding a distro. Hog does not shut WSL down and does not restart the PC.",
    "Installing the Windows WSL platform. Hog will not shut WSL down or restart the PC.",
  );
  bindDockerInstall(
    "docker-engine-install",
    "containers:docker-engine-install",
    "Install Docker Engine on this computer? Hog will step aside and Ubuntu will ask for your password. Hog adds docker-ce beside Docker Desktop and puts you in the docker group. Log out and back in after it finishes. Docker Desktop is not removed.",
    "Hog is stepping aside. Ubuntu will ask for your password, then install Docker Engine. Docker Desktop is not removed.",
  );
  bindDockerInstall(
    "docker-desktop-install",
    "containers:docker-desktop-install",
    "Install Docker Desktop on this computer? Hog will step aside and Ubuntu will ask for your password. Docker Desktop runs containers in a virtual machine and cannot pass through the NVIDIA GPU.",
    "Hog is stepping aside. Ubuntu will ask for your password, then install Docker Desktop. GPU passthrough stays on Docker Engine.",
  );
  bindDockerInstall(
    "docker-group-join",
    "containers:docker-group-join",
    "Add this account to the docker group? Hog will step aside and Ubuntu will ask for your password. Log out and back in after it finishes so Docker Engine can be used.",
    "Hog is stepping aside. Ubuntu will ask for your password, then add this account to the docker group.",
  );
  $("node-btn").addEventListener("click", () => openUrl("https://browser-node.netlify.app/"));
  $("clear-history").addEventListener("click", () => {
    localStorage.setItem(HISTORY_KEY, "[]");
    renderHistory();
    syncPageView();
  });
  document.querySelectorAll("[data-url]").forEach((button) => {
    button.addEventListener("click", () => openUrl(button.dataset.url));
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("#net-menu, .swap-token-menu")) return;
    if (!event.target.closest("#bm-more, #bm-more-menu")) {
      const more = $("bm-more-menu");
      if (more && !more.hidden) {
        more.hidden = true;
        $("bm-more").setAttribute("aria-expanded", "false");
      }
    }
    if (event.target.closest("#page-menu-btn, #page-menu, #shields, #shields-panel, #history-btn, #history-panel, #settings-btn, #settings-menu")) return;
    closePopovers();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      hideSuggestions();
      closePopovers();
    }
    onShortcut(event);
  });
  window.addEventListener("message", (event) => {
    const fromPage = event.source === frame.contentWindow;
    const fromNode = event.source === nodeFrame.contentWindow;
    if (!fromPage && !fromNode) return;
    const data = event.data;
    if (!data || data.source !== "hog") return;
    if (data.type === "node-sync") {
      if (fromNode) setNodeSynced(data.synced === true);
      return;
    }
    if (data.type !== "navigate") return;
    if (fromNode && data.url && !isNodeUrl(data.url)) createTab();
    openUrl(data.url, { method: data.method, fields: data.fields });
  });

  $("wallet-edge").addEventListener("pointerenter", () => heatEdge("wallet", true));
  $("wallet-edge").addEventListener("pointerleave", (event) => heatEdge("wallet", false, event));
  $("wallet-edge").addEventListener("focus", () => heatEdge("wallet", true));
  $("wallet-edge").addEventListener("blur", () => heatEdge("wallet", false));
  $("wallet-edge").addEventListener("click", () => setWalletOpen(wallet.classList.contains("is-hidden")));
  $("tabs-edge").addEventListener("pointerenter", () => heatEdge("tabs", true));
  $("tabs-edge").addEventListener("pointerleave", (event) => heatEdge("tabs", false, event));
  $("tabs-edge").addEventListener("focus", () => heatEdge("tabs", true));
  $("tabs-edge").addEventListener("blur", () => heatEdge("tabs", false));
  $("tabs-edge").addEventListener("click", () => setTabsOpen($("stage").classList.contains("is-tabs-closed")));
  bindSpotDrag("tabs");
  bindSpotDrag("wallet");
  $("net-btn").addEventListener("click", () => setNetOpen($("net-panel").hidden));
  $("net-list").addEventListener("click", (event) => {
    const option = event.target.closest("[data-chain]");
    if (!option) return;
    setNetOpen(false);
    const next = option.dataset.chain === "wart"
      ? (isWartChain() ? selectedChain() : savedWartNet())
      : option.dataset.chain;
    if (networkSelect.value === next) return;
    networkSelect.value = next;
    networkSelect.dispatchEvent(new Event("change"));
  });
  $("wart-net").addEventListener("click", () => {
    if (!isWartChain()) return;
    networkSelect.value = selectedChain() === "defi" ? "mainnet" : "defi";
    networkSelect.dispatchEvent(new Event("change"));
  });
  $("bal-refresh").addEventListener("click", () => refreshWallet());
  networkSelect.addEventListener("change", () => {
    const chain = selectedChain();
    localStorage.setItem(CHAIN_KEY, chain);
    if (isWartChain(chain)) localStorage.setItem("hog-wart-net", chain);
    clearReview();
    balance = null;
    syncNetworkActions();
    paintNetMenu();
    if (!session) return;
    showWalletPage("home");
    paintChain();
    renderBalance();
    applyWalletChainToSites();
    refreshWallet();
  });
  document.querySelectorAll("[data-wpage]").forEach((button) => {
    button.addEventListener("click", () => showWalletPage(button.dataset.wpage));
  });
  document.querySelectorAll("[data-back]").forEach((button) => {
    button.addEventListener("click", () => showWalletPage(button.dataset.back || "home"));
  });
  const activityPage = $("wpage-activity");
  if (activityPage) {
    activityPage.addEventListener("click", onActivityClick);
    activityPage.addEventListener("keydown", onActivityKey);
  }
  $("home-activity-all").addEventListener("click", () => showWalletPage("activity"));
  $("go-send").addEventListener("click", () => showWalletPage("send"));
  $("go-receive").addEventListener("click", () => showWalletPage("receive"));
  $("go-receive-defi").addEventListener("click", () => showWalletPage("receive"));
  $("go-swap").addEventListener("click", () => showWalletPage("swap"));
  $("go-liquidity").addEventListener("click", () => showWalletPage("liquidity"));
  $("go-mint").addEventListener("click", () => showWalletPage("mint"));
  $("trade-swap").addEventListener("click", () => showWalletPage("swap"));
  $("trade-safe").addEventListener("click", () => showWalletPage("safetrade"));
  $("trade-aave").addEventListener("click", () => showWalletPage("aave"));
  $("open-safetrade").addEventListener("click", () => openUrl("https://safetrade.com"));
  const openAave = $("open-aave");
  if (openAave) openAave.addEventListener("click", () => openUrl("https://app.aave.com"));
  $("swap-find").addEventListener("click", findSwapAssets);
  $("swap-max").addEventListener("click", fillSwapMax);
  $("swap-form").addEventListener("submit", (event) => submitDexSwap(event));
  $("swap-dex-chips").addEventListener("click", (event) => {
    const button = event.target.closest("[data-dex-mode]");
    if (!button) return;
    swapDexMode = button.dataset.dexMode || "limit";
    marketReview.swap = null;
    paintDexMode();
  });
  $("swap-open-pool").addEventListener("click", () => showWalletPage("liquidity"));
  $("chain-swap-chips").addEventListener("click", (event) => {
    const button = event.target.closest("[data-chain-mode], [data-chain-target], [data-chain-venue]");
    if (!button) return;
    if (button.dataset.chainMode) {
      chainForm.mode = button.dataset.chainMode;
      chainForm.target = "";
      chainForm.direction = "deposit";
    }
    if (button.dataset.chainTarget) chainForm.target = button.dataset.chainTarget;
    if (button.dataset.chainVenue) chainForm.venue = button.dataset.chainVenue;
    chainForm.payId = "";
    chainForm.receiveId = "";
    $("chain-swap-amount").value = "";
    closeChainConfirm();
    paintChainSwap();
  });
  $("chain-swap-slip").addEventListener("click", (event) => {
    const button = event.target.closest("[data-chain-slip]");
    if (!button) return;
    chainForm.slippage = Number(button.dataset.chainSlip);
    paintChainSlip();
    scheduleChainQuote();
  });
  bindMarkMenu("chain-swap-pay", (id) => {
    chainForm.payId = id;
    closeChainConfirm();
    paintChainSwap();
  });
  bindMarkMenu("chain-swap-receive", (id) => {
    chainForm.receiveId = id;
    closeChainConfirm();
    paintChainSwap();
  });
  $("chain-swap-amount").addEventListener("input", () => {
    const field = $("chain-swap-amount");
    field.value = field.value.replace(/[^0-9.]/g, "");
    closeChainConfirm();
    scheduleChainQuote();
  });
  $("chain-swap-max").addEventListener("click", () => fillChainMax());
  $("chain-swap-flip").addEventListener("click", () => flipChainSwap());
  $("chain-swap-go").addEventListener("click", () => reviewChainSwap());
  $("chain-swap-back").addEventListener("click", () => closeChainConfirm());
  $("chain-swap-ok").addEventListener("click", () => closeChainConfirm());
  $("liq-form").addEventListener("submit", (event) => reviewMarket(event, depositSpec()));
  $("liq-out-form").addEventListener("submit", (event) => reviewMarket(event, withdrawSpec()));
  $("mint-form").addEventListener("submit", (event) => reviewMarket(event, mintSpec()));
  armMarketReset("swap", "swap-review", "swap-button", () => (swapDexMode === "market" ? "Review market" : "Review swap"), ["swap-query", "swap-amount", "swap-price", "swap-decimals", "swap-fee", "swap-side"]);
  armMarketReset("deposit", "liq-review", "liq-button", "Review deposit", ["liq-asset", "liq-asset-amount", "liq-wart", "liq-decimals", "liq-fee"]);
  armMarketReset("withdraw", "liq-out-review", "liq-out-button", "Review withdrawal", ["liq-asset", "liq-shares", "liq-fee"]);
  armMarketReset("mint", "mint-review", "mint-button", "Review mint", ["mint-name", "mint-supply", "mint-decimals", "mint-fee"]);
  $("name-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("account-name").value.trim().slice(0, 32);
    if (name) localStorage.setItem(NAME_KEY, name);
    else localStorage.removeItem(NAME_KEY);
    if (session && session.hasPhrase) {
      const book = readAccountBook();
      const index = savedAccountIndex();
      if (book[index]) {
        book[index].name = name || `Account ${index + 1}`;
        writeAccountBook(book);
      }
    }
    $("w-title").textContent = name || "Warthog";
    $("account-label").textContent = name || "Account";
  });
  $("key-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("key-error").textContent = "";
    const record = savedRecord();
    if (!record) return;
    try {
      let privateKey = await openKey(record, $("key-pass").value);
      let phrase = "";
      let root = null;
      try {
        root = chainAccountsFromPrivateKey(privateKey);
        if (root.address !== record.address) throw new Error("The saved wallet did not decrypt");
        if (record.phrase) {
          phrase = await openKey(record.phrase, $("key-pass").value);
          const check = chainAccountsFromPhrase(phrase, 0);
          check.privateKey = "";
          check.evmKey = "";
          check.phrase = "";
        }
        const shown = (await vaultCall("exportKey", {})).privateKey;
        $("revealed-key").hidden = false;
        $("revealed-key").value = shown;
        $("key-pass").value = "";
      } finally {
        privateKey = "";
        phrase = "";
        if (root) {
          root.privateKey = "";
          root.evmKey = "";
        }
      }
      setTimeout(() => {
        $("revealed-key").value = "";
        $("revealed-key").hidden = true;
      }, 20000);
    } catch {
      $("key-error").textContent = "Wrong password.";
    }
  });
  const phraseReveal = $("phrase-reveal-form");
  if (phraseReveal) {
    phraseReveal.addEventListener("submit", async (event) => {
      event.preventDefault();
      const error = $("phrase-error");
      if (error) error.textContent = "";
      const record = savedRecord();
      if (!record || !record.phrase) return;
      try {
        let phrase = await openKey(record.phrase, $("phrase-pass-reveal").value);
        let root = null;
        try {
          root = chainAccountsFromPhrase(phrase, 0);
          const exported = await vaultCall("exportPhrase", {});
          $("revealed-phrase").hidden = false;
          $("revealed-phrase").value = exported.phrase;
          $("phrase-pass-reveal").value = "";
        } finally {
          phrase = "";
          if (root) {
            root.privateKey = "";
            root.evmKey = "";
            root.phrase = "";
          }
        }
        setTimeout(() => {
          $("revealed-phrase").value = "";
          $("revealed-phrase").hidden = true;
        }, 20000);
      } catch {
        if (error) error.textContent = "Wrong password.";
      }
    });
  }
  const accountAdd = $("account-add");
  if (accountAdd) {
    accountAdd.addEventListener("click", async () => {
      const note = $("account-limit");
      try {
        if (!session || !session.hasPhrase) return;
        const book = readAccountBook();
        if (book.length >= 51) return;
        const index = book.length;
        const next = await vaultCall("activate", { index });
        const name = `Account ${index + 1}`;
        book.push({ name, address: next.address });
        writeAccountBook(book);
        localStorage.setItem(ACCOUNT_INDEX_KEY, String(index));
        localStorage.setItem(NAME_KEY, name);
        $("w-title").textContent = name;
        $("account-label").textContent = name;
        startSession(next);
        await refreshWallet();
        renderAccounts();
      } catch (error) {
        if (note) note.textContent = error.message;
      }
    });
  }
  const accountList = $("account-list");
  if (accountList) {
    accountList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-account-index]");
      if (!button || button.disabled) return;
      const note = $("account-limit");
      usePhraseAccount(Number(button.dataset.accountIndex)).catch((error) => {
        if (note) note.textContent = error.message;
      });
    });
  }
  $("autolock").addEventListener("change", () => {
    localStorage.setItem(LOCK_KEY, $("autolock").value);
    scheduleLock();
  });
  document.querySelectorAll("[data-display]").forEach((button) => {
    button.addEventListener("click", () => {
      localStorage.setItem(DISPLAY_KEY, button.dataset.display);
      renderDisplayPicks();
      renderBalance();
    });
  });
  document.addEventListener("pointerdown", scheduleLock);
  document.addEventListener("keydown", scheduleLock);
  setInterval(paintLockLeft, 1000);
  bindDesktop();

  $("create").addEventListener("click", () => showStep("create"));
  $("hub-unlock").addEventListener("click", () => showStep("unlock"));
  $("show-import").addEventListener("click", () => showStep("restore"));
  $("setup-back").addEventListener("click", () => showHub());
  $("mode-side").addEventListener("click", () => setWindowCopy(true));
  $("mode-dropdown").addEventListener("click", () => setWindowCopy(false));
  $("restore-key").addEventListener("click", () => showStep("import"));
  $("restore-seed").addEventListener("click", () => showStep("phrase"));
  $("restore-file").addEventListener("click", () => showStep("file"));
  $("file-form").addEventListener("submit", (event) => {
    importWalletFile(event);
  });
  $("restore-ledger").addEventListener("click", () => {
    showLimit("A Ledger Nano stays in the extension. This window cannot see the device.");
  });
  $("create-name-form").addEventListener("submit", (event) => {
    event.preventDefault();
    setSetupError("");
    const name = $("create-name").value.trim().slice(0, 32);
    if (!name) {
      setSetupError("Enter a wallet name first.");
      return;
    }
    localStorage.setItem(NAME_KEY, name);
    $("w-title").textContent = name;
    pendingAccount = createPhraseAccount();
    $("new-key").value = pendingAccount.phrase;
    $("saved-key").checked = false;
    $("create-pass").value = "";
    $("create-pass2").value = "";
    showStep("key");
  });
  $("create-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    setSetupError("");
    if (!pendingAccount) return;
    if (!$("saved-key").checked) {
      setSetupError("Save the recovery phrase before continuing.");
      return;
    }
    const password = $("create-pass").value;
    if (password.length < 8) {
      setSetupError("Use a password of at least 8 characters.");
      return;
    }
    if (password !== $("create-pass2").value) {
      setSetupError("Passwords do not match.");
      return;
    }
    try {
      await saveAccount(pendingAccount, password);
    } catch (error) {
      setSetupError(error.message);
    }
  });
  $("phrase-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    setSetupError("");
    const password = $("phrase-pass").value;
    if (password.length < 8) {
      setSetupError("Use a password of at least 8 characters.");
      return;
    }
    if (savedRecord() && !window.confirm("Replace the wallet saved in this window with this phrase?")) return;
    try {
      const account = chainAccountsFromPhrase($("import-phrase").value);
      await saveAccount(account, password);
      $("import-phrase").value = "";
      $("phrase-pass").value = "";
    } catch (error) {
      setSetupError(error.message);
    }
  });
  $("import-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    setSetupError("");
    const password = $("import-pass").value;
    if (password.length < 8) {
      setSetupError("Use a password of at least 8 characters.");
      return;
    }
    try {
      const account = chainAccountsFromPrivateKey($("import-key").value);
      await saveAccount(account, password);
      $("import-key").value = "";
      $("import-pass").value = "";
    } catch (error) {
      setSetupError(error.message);
    }
  });
  $("unlock-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    setSetupError("");
    const record = savedRecord();
    if (!record) return;
    try {
      let privateKey = await openKey(record, $("unlock-pass").value);
      let phrase = "";
      try {
        if (record.phrase) phrase = await openKey(record.phrase, $("unlock-pass").value);
        await enterWallet(privateKey, phrase);
      } finally {
        privateKey = "";
        phrase = "";
      }
      $("unlock-pass").value = "";
      showOpen();
      await refreshWallet();
    } catch {
      setSetupError("Wrong password.");
    }
  });
  $("unlock-passkey").addEventListener("click", async () => {
    setSetupError("");
    const record = passkeyRecord();
    if (!record) return;
    try {
      const secret = await assertHogPasskey(record);
      const opened = await openWithPrf(secret, record);
      try {
        await enterWallet(opened.privateKey, opened.phrase);
      } finally {
        opened.privateKey = "";
        opened.phrase = "";
      }
      showOpen();
      await refreshWallet();
    } catch (error) {
      setSetupError(passkeyMessage(error));
    }
  });
  $("forget").addEventListener("click", forgetWallet);
  $("forget-open").addEventListener("click", forgetWallet);
  $("lock").addEventListener("click", () => lockWallet());
  $("copy-address").addEventListener("click", () => {
    copyAddress($("w-addr-short"), () => shortAddress(activeAddress()));
  });
  $("copy-receive").addEventListener("click", () => {
    copyAddress($("copy-receive"), () => "Copy address");
  });
  $("refresh").addEventListener("click", () => refreshWallet());
  $("send-max").addEventListener("click", () => fillMax());
  $("send-form").addEventListener("submit", (event) => {
    reviewOrSend(event);
  });
  for (const id of ["send-to", "send-amount", "send-fee"]) {
    $(id).addEventListener("input", () => {
      if (reviewing) clearReview();
    });
  }
  $("passkey-add").addEventListener("click", () => {
    addPasskey().catch((error) => {
      const note = $("passkey-error");
      if (note) note.textContent = passkeyMessage(error);
    });
  });
  $("passkey-remove").addEventListener("click", () => {
    localStorage.removeItem(PASSKEY_KEY);
    paintPasskey();
    const note = $("passkey-note");
    if (note) note.textContent = "Passkey removed. The password still unlocks this wallet.";
  });
  for (const button of document.querySelectorAll("#wpage-aave [data-aave-action]")) {
    button.addEventListener("click", () => {
      aaveAction = button.dataset.aaveAction || "supply";
      aaveAssetKey = "";
      aaveFull = false;
      $("aave-amount").value = "";
      clearAaveActionError();
      clearAaveReview();
      paintAave();
    });
  }
  $("aave-amount").addEventListener("input", () => {
    const field = $("aave-amount");
    const cleaned = field.value.replace(/[^0-9.]/g, "");
    if (cleaned !== field.value) field.value = cleaned;
    aaveFull = false;
    clearAaveActionError();
    clearAaveReview();
    paintAaveLive();
  });
  $("aave-max").addEventListener("click", () => fillAaveMax());
  $("aave-refresh").addEventListener("click", () => loadAavePage());
  $("aave-unwrap").addEventListener("change", () => {
    clearAaveReview();
    paintAaveLive();
  });
  $("aave-go").addEventListener("click", () => reviewAave());
  $("aave-review-cancel").addEventListener("click", () => {
    clearAaveReview();
    paintAaveLive();
  });
  $("aave-review-go").addEventListener("click", () => runAave());
  $("safe-key").addEventListener("input", () => paintSafeCheckButton());
  $("safe-secret").addEventListener("input", () => paintSafeCheckButton());
  $("safe-key-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void checkSafeBalances();
  });
  $("safe-clear").addEventListener("click", () => {
    safeCreds = null;
    safeRows = [];
    safeChecked = false;
    safeChecking = false;
    safeCheckGen += 1;
    $("safe-key").value = "";
    $("safe-secret").value = "";
    $("safe-check-error").textContent = "";
    paintSafePage();
  });
  document.querySelector("#wpage-safetrade").addEventListener("click", (event) => {
    const panel = event.target.closest("[data-safe-panel]");
    if (panel) {
      safeUi.panel = panel.dataset.safePanel || "swap";
      safeUi.confirm = false;
      $("safe-error").textContent = "";
      paintSafeChrome();
      if (safeUi.panel === "limit" && safeChecked && safeCreds) {
        paintSafeOrders().catch(() => paintSafeOrdersEmpty());
      }
      return;
    }
    const slip = event.target.closest("[data-safe-slip]");
    if (slip) {
      safeUi.slippage = slip.dataset.safeSlip === "" ? null : Number(slip.dataset.safeSlip);
      safeUi.confirm = false;
      paintSafeChrome();
    }
  });
  bindMarkMenu("safe-network", (id) => {
    safeUi.network = id;
    const first = routesOn(safeUi.network)[0];
    safeUi.payId = first ? first.id : "";
    safeUi.receiveId = "";
    safeUi.confirm = false;
    paintSafeChrome();
    void refreshSafeBook();
  });
  bindMarkMenu("safe-pay", (id) => {
    safeUi.payId = id;
    safeUi.confirm = false;
    paintSafeChrome();
    void refreshSafeBook();
  });
  bindMarkMenu("safe-receive", (id) => {
    safeUi.receiveId = id;
    safeUi.confirm = false;
    paintSafeChrome();
    void refreshSafeBook();
  });
  $("safe-flip").addEventListener("click", () => flipSafeLegs());
  $("safe-amount").addEventListener("input", () => {
    $("safe-amount").value = $("safe-amount").value.replace(/[^0-9.]/g, "");
    safeUi.confirm = false;
    paintSafeQuote();
  });
  $("safe-price").addEventListener("input", () => {
    $("safe-price").value = $("safe-price").value.replace(/[^0-9.]/g, "");
    safeUi.confirm = false;
    paintSafeQuote();
  });
  $("safe-last").addEventListener("click", () => {
    if (!(safeUi.last > 0)) return;
    const pair = currentSafePair();
    $("safe-price").value = pair ? safeUi.last.toFixed(pair.market.pricePlaces) : String(safeUi.last);
    paintSafeQuote();
  });
  $("safe-max").addEventListener("click", () => fillSafeMax());
  $("safe-order").addEventListener("click", () => reviewSafeTrade());
  $("safe-confirm-back").addEventListener("click", () => {
    safeUi.confirm = false;
    $("safe-confirm").hidden = true;
  });
  $("safe-confirm-go").addEventListener("click", () => submitSafeTrade());
  $("safe-book").addEventListener("click", (event) => {
    const button = event.target.closest("[data-book-price]");
    if (!button || safeUi.panel !== "limit") return;
    $("safe-price").value = button.dataset.bookPrice;
    paintSafeQuote();
  });
  $("safe-orders").addEventListener("click", (event) => {
    const button = event.target.closest("[data-safe-cancel]");
    if (!button || !safeCreds) return;
    safeCancelOrder(safeCreds, button.dataset.safeCancel)
      .then(() => paintSafePage())
      .catch((error) => {
        $("safe-error").textContent = error.message;
      });
  });
  $("dapp-reject").addEventListener("click", () => finishDapp(false));
  $("dapp-ok").addEventListener("click", () => finishDapp(true));
  $("dapp-sure").addEventListener("change", () => {
    $("dapp-ok").disabled = $("dapp-sure-row").hidden ? false : !$("dapp-sure").checked;
  });
  $("site-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-origin]");
    if (!button) return;
    disconnectSite(button.dataset.origin);
  });
}

function passkeyRecord() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PASSKEY_KEY) || "");
    if (!parsed || !parsed.credentialId || !parsed.ciphertext || !parsed.iv || !parsed.prfSalt) return null;
    return parsed;
  } catch {
    return null;
  }
}

function paintPasskey() {
  const has = Boolean(passkeyRecord());
  const unlock = $("unlock-passkey");
  if (unlock) unlock.hidden = !has;
  const remove = $("passkey-remove");
  if (remove) remove.hidden = !has;
}

function passkeyMessage(error) {
  if (error && error.name === "NotAllowedError") return "Passkey was canceled.";
  return error instanceof Error ? error.message : "Passkey failed.";
}

function prfBytes(credential) {
  const first = credential?.getClientExtensionResults?.()?.prf?.results?.first;
  if (!first) return null;
  return new Uint8Array(first);
}

async function assertHogPasskey(record) {
  if (!window.PublicKeyCredential || !navigator.credentials) {
    throw new Error("This window has no passkey support.");
  }
  const allow = { type: "public-key", id: base64UrlToBytes(record.credentialId) };
  if (Array.isArray(record.transports) && record.transports.length) allow.transports = record.transports;
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      userVerification: "required",
      allowCredentials: [allow],
      extensions: { prf: { eval: { first: base64UrlToBytes(record.prfSalt) } } },
      timeout: 60000,
    },
  });
  const secret = prfBytes(assertion);
  if (!secret) throw new Error("This passkey has no PRF secret. Use the password.");
  return secret;
}

async function addPasskey() {
  const error = $("passkey-error");
  if (error) error.textContent = "";
  if (!session) return;
  if (!window.PublicKeyCredential || !navigator.credentials) {
    throw new Error("This window has no passkey support.");
  }
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const created = await navigator.credentials.create({
    publicKey: {
      rp: { name: "Hog", id: location.hostname },
      user: {
        id: crypto.getRandomValues(new Uint8Array(16)),
        name: "hog-wallet",
        displayName: localStorage.getItem(NAME_KEY) || "Hog wallet",
      },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
      timeout: 60000,
    },
  });
  const transports = created.response.getTransports?.() || [];
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      userVerification: "required",
      allowCredentials: [{ type: "public-key", id: created.rawId, transports }],
      extensions: { prf: { eval: { first: salt } } },
      timeout: 60000,
    },
  });
  const secret = prfBytes(assertion);
  if (!secret) throw new Error("This passkey has no PRF secret. Use the password.");
  const exported = session.hasPhrase
    ? { phrase: (await vaultCall("exportPhrase", {})).phrase, privateKey: "" }
    : { phrase: "", privateKey: (await vaultCall("exportKey", {})).privateKey };
  try {
    const sealed = await sealWithPrf(secret, exported);
    localStorage.setItem(PASSKEY_KEY, JSON.stringify({
      credentialId: bytesToBase64Url(new Uint8Array(created.rawId)),
      rpId: location.hostname,
      iv: sealed.iv,
      ciphertext: sealed.ciphertext,
      prfSalt: bytesToBase64Url(salt),
      transports,
    }));
  } finally {
    exported.phrase = "";
    exported.privateKey = "";
  }
  paintPasskey();
  const note = $("passkey-note");
  if (note) note.textContent = "Passkey saved. The password still unlocks this wallet.";
}

async function enterWallet(privateKeyIn, phraseIn) {
  const record = savedRecord();
  if (!record) throw new Error("No wallet is saved in this window.");
  let privateKey = privateKeyIn || "";
  let phrase = phraseIn || "";
  const derived = [];
  try {
    let account = null;
    if (privateKey) {
      account = chainAccountsFromPrivateKey(privateKey);
      derived.push(account);
    }
    if (phrase) {
      const root = chainAccountsFromPhrase(phrase, 0);
      derived.push(root);
      if (root.address !== record.address) throw new Error("The saved wallet did not decrypt to its address");
      if (!readAccountBook().length) resetAccountBook(root);
      let index = savedAccountIndex();
      const book = readAccountBook();
      const picked = chainAccountsFromPhrase(phrase, index);
      derived.push(picked);
      if (!book[index] || book[index].address !== picked.address) index = 0;
      localStorage.setItem(ACCOUNT_INDEX_KEY, String(index));
      account = index === 0 ? root : picked;
    } else if (!account || account.address !== record.address) {
      throw new Error("The saved wallet did not decrypt to its address");
    }
    const opened = await vaultCall("unlock", {
      privateKey: account.privateKey,
      phrase,
      accountIndex: account.accountIndex || 0,
    });
    startSession(opened);
  } finally {
    privateKey = "";
    phrase = "";
    for (const row of derived) {
      row.privateKey = "";
      row.evmKey = "";
      row.phrase = "";
    }
  }
}

function aaveUsd(value) {
  if (!Number.isFinite(value)) return "—";
  return `$${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}

function aaveAmount(raw, decimals, places = 6) {
  const text = formatUnits(raw, decimals);
  const dot = text.indexOf(".");
  if (dot < 0) return text;
  const frac = text.slice(dot + 1, dot + 1 + places).replace(/0+$/, "");
  return frac ? `${text.slice(0, dot)}.${frac}` : text.slice(0, dot);
}

function aaveNoCap(value) {
  return value >= 2n ** 255n;
}

function aaveHealthClass(wad) {
  const n = healthToNumber(wad);
  if (n == null || !Number.isFinite(n)) return "is-none";
  if (n < 1.2) return "is-bad";
  if (n < 1.5) return "is-mid";
  return "is-ok";
}

function aaveBadge(wad) {
  const n = healthToNumber(wad);
  if (n == null || !Number.isFinite(n)) return { label: "No debt", cls: "is-none" };
  if (n < 1.2) return { label: "At risk", cls: "is-bad" };
  if (n < 1.5) return { label: "Caution", cls: "is-mid" };
  return { label: "Healthy", cls: "is-ok" };
}

function aaveMark(symbol) {
  const el = document.createElement("span");
  el.className = "aave-mark";
  el.style.background = AAVE_MARKS[symbol] || "#3f3f46";
  el.textContent = String(symbol || "").slice(0, 3);
  return el;
}

function aaveHeading(text) {
  const p = document.createElement("p");
  p.className = "aave-k aave-sec";
  p.textContent = text;
  return p;
}

function aaveEmpty(text) {
  const p = document.createElement("p");
  p.className = "aave-empty";
  p.textContent = text;
  return p;
}

function showAaveProblem(text) {
  aaveLoadNote = text || "";
  const error = $("aave-error");
  if (error) error.textContent = aaveLoadNote;
}

function clearAaveActionError() {
  const error = $("aave-error");
  if (error) error.textContent = aaveLoadNote;
}

function clearAaveReview() {
  aavePending = null;
  const review = $("aave-review");
  if (review) review.hidden = true;
  const go = $("aave-go");
  if (go) go.hidden = false;
}

function aaveChoices() {
  const market = aaveMarket;
  if (!market) return [];
  const reserves = market.reserves;
  const weth = reserves.find((row) => row.id === 0);
  if (aaveAction === "supply") {
    const list = reserves.filter((row) => row.collateral && row.collateralFactorBps > 0 && !row.frozen && !row.paused);
    return [
      ...(weth ? [{ key: "eth", symbol: "ETH", sub: "wraps to WETH", reserve: weth }] : []),
      ...list.map((row) => ({
        key: String(row.id),
        symbol: row.symbol,
        sub: `LTV ${(row.collateralFactorBps / 100).toFixed(0)}%`,
        reserve: row,
      })),
    ];
  }
  if (aaveAction === "withdraw") {
    return reserves
      .filter((row) => row.collateral && (row.collateralFactorBps > 0 || row.supplied > 0n))
      .map((row) => ({
        key: String(row.id),
        symbol: row.symbol,
        sub: `${aaveAmount(row.supplied, row.decimals, 4)} supplied`,
        reserve: row,
      }));
  }
  if (aaveAction === "borrow") {
    return reserves.filter((row) => row.canBorrow).map((row) => ({
      key: String(row.id),
      symbol: row.symbol,
      sub: `~${rateToPercent(row.drawnRateRay)} APR${row.id === 0 ? " · or ETH" : ""}`,
      reserve: row,
    }));
  }
  return reserves.filter((row) => row.debt > 0n).map((row) => ({
    key: String(row.id),
    symbol: row.symbol,
    sub: `owe ${aaveAmount(row.debt, row.decimals, 4)}`,
    reserve: row,
  }));
}

function aaveSelection() {
  const choices = aaveChoices();
  const found = choices.find((row) => row.key === aaveAssetKey) || choices[0] || null;
  if (found) aaveAssetKey = found.key;
  return { choices, selected: found };
}

function aaveRoomLabel(row) {
  return aaveNoCap(row.borrowRoom) ? "no cap" : `${aaveAmount(row.borrowRoom, row.decimals, 2)} ${row.symbol}`;
}

function aaveRoom(market, reserve, fromEth) {
  if (!market || !reserve) return "";
  if (aaveAction === "supply") {
    if (fromEth) {
      return `ETH in wallet ${aaveAmount(market.ethBalance, 18)} · keeps ${aaveAmount(market.ethGasReserve, 18, 4)} ETH for gas · most you can supply ${aaveAmount(maxWrappableEth(market), 18)}`;
    }
    const room = aaveNoCap(reserve.supplyRoom) ? "no cap" : aaveAmount(reserve.supplyRoom, reserve.decimals, 2);
    return `In wallet ${aaveAmount(reserve.walletBalance, reserve.decimals)} ${reserve.symbol} · supply room ${room}`;
  }
  if (aaveAction === "withdraw") {
    return `Supplied ${aaveAmount(reserve.supplied, reserve.decimals)} ${reserve.symbol} · safe to withdraw ${aaveAmount(maxSafeWithdraw(market, reserve), reserve.decimals)}`;
  }
  if (aaveAction === "borrow") {
    return `Safe to borrow now ${aaveAmount(maxSafeBorrow(market, reserve), reserve.decimals)} ${reserve.symbol} (keeps health factor ≥ 1.5) · room under Aave's limits ${aaveRoomLabel(reserve)}`;
  }
  const base = `Debt ${aaveAmount(reserve.debt, reserve.decimals, 8)} ${reserve.symbol} · in wallet ${aaveAmount(reserve.walletBalance, reserve.decimals)}`;
  return reserve.id === 0 ? `${base} · ETH ${aaveAmount(market.ethBalance, 18)} can be wrapped to cover a shortfall` : base;
}

function aaveProjected(market, reserve) {
  if (!market || !reserve || aaveAction === "supply") return null;
  const text = ($("aave-amount").value || "").trim();
  if (!text) return null;
  let parsed;
  try {
    parsed = parseAaveAmount(text, reserve.decimals);
  } catch {
    return null;
  }
  if (aaveAction === "borrow") {
    const wad = healthAfterBorrow(market, reserve, parsed);
    return { text: formatHealth(wad), wad };
  }
  if (aaveAction === "repay") {
    const sent = parsed > reserve.debt ? reserve.debt : parsed;
    const wad = healthAfterRepay(market, reserve, sent);
    return { text: formatHealth(wad), wad };
  }
  const wad = healthAfterWithdraw(market, reserve, parsed);
  return { text: formatHealth(wad), wad };
}

function paintAaveAmountMark(symbol) {
  const row = document.querySelector("#wpage-aave .aave-amount");
  if (!row) return;
  const current = row.querySelector(".aave-mark");
  if (!symbol) {
    if (current) current.remove();
    return;
  }
  if (!current) {
    row.prepend(aaveMark(symbol));
    return;
  }
  current.style.background = AAVE_MARKS[symbol] || "#3f3f46";
  current.textContent = symbol.slice(0, 3);
}

function paintAaveLive() {
  const market = aaveMarket;
  const { selected } = aaveSelection();
  const reserve = selected ? selected.reserve : null;
  const fromEth = aaveAction === "supply" && selected && selected.key === "eth";
  const symbolShown = fromEth ? "ETH" : reserve ? reserve.symbol : "";
  const amountInput = $("aave-amount");
  if (amountInput) amountInput.placeholder = symbolShown ? `Amount of ${symbolShown}` : "Amount";
  paintAaveAmountMark(symbolShown);
  const unwrapRow = $("aave-unwrap-row");
  if (unwrapRow) {
    const show = Boolean(reserve && reserve.id === 0 && (aaveAction === "borrow" || aaveAction === "withdraw"));
    unwrapRow.hidden = !show;
    const label = $("aave-unwrap-label");
    if (label) {
      label.textContent = `Unwrap to ETH after ${aaveAction === "borrow" ? "borrowing" : "withdrawing"} (one extra transaction)`;
    }
  }
  const room = $("aave-room");
  if (room) room.textContent = aaveRoom(market, reserve, fromEth);
  const after = $("aave-after");
  const afterValue = $("aave-after-value");
  const afterBlock = $("aave-after-block");
  if (after && afterValue) {
    const projected = aaveProjected(market, reserve);
    after.hidden = !projected;
    after.classList.remove("is-ok", "is-mid", "is-bad", "is-none");
    if (projected) {
      after.classList.add(aaveHealthClass(projected.wad));
      afterValue.textContent = projected.text;
      const blocked = (aaveAction === "borrow" || aaveAction === "withdraw")
        && projected.wad != null
        && (healthToNumber(projected.wad) ?? Infinity) < 1.5;
      if (afterBlock) afterBlock.hidden = !blocked;
    }
  }
  const max = $("aave-max");
  if (max) max.disabled = !market || !reserve;
  const go = $("aave-go");
  if (go && !aavePending) {
    const verb = aaveAction === "repay" ? "repayment" : aaveAction === "withdraw" ? "withdrawal" : aaveAction;
    const amount = (amountInput && amountInput.value || "").trim();
    let label = `Review ${verb}`;
    let disabled = false;
    if (aavePlanning) {
      label = "Checking…";
      disabled = true;
    } else if (!market) {
      label = aaveLoadNote ? "Aave unavailable" : "Loading Aave…";
      disabled = true;
    } else if (!reserve) {
      label = aaveAction === "repay" ? "No debt to repay" : "Nothing to choose";
      disabled = true;
    } else if (!amount) {
      label = "Enter an amount";
      disabled = true;
    }
    go.textContent = label;
    go.disabled = disabled;
  }
}

function aavePos(symbol, value, sub, badge, onClick) {
  const row = document.createElement(onClick ? "button" : "div");
  row.className = "aave-pos";
  if (onClick) {
    row.type = "button";
    row.addEventListener("click", onClick);
  }
  row.append(aaveMark(symbol));
  const grow = document.createElement("span");
  grow.className = "grow";
  const name = document.createElement("strong");
  name.textContent = symbol;
  grow.append(name);
  if (sub) {
    const small = document.createElement("small");
    small.textContent = sub;
    grow.append(small);
  }
  const val = document.createElement("span");
  val.className = "val";
  const strong = document.createElement("strong");
  strong.textContent = value;
  val.append(strong);
  if (badge) {
    const note = document.createElement("small");
    note.textContent = badge;
    val.append(note);
  }
  row.append(grow, val);
  return row;
}

function pickAaveAsset(action, id) {
  aaveAction = action;
  aaveAssetKey = String(id);
  aaveFull = false;
  const amount = $("aave-amount");
  if (amount) amount.value = "";
  clearAaveActionError();
  clearAaveReview();
  paintAave();
}

function paintAavePositions(market, priceDecimals) {
  const pos = $("aave-positions");
  const hint = $("aave-pos-hint");
  if (!pos) return;
  const suppliedRows = market ? market.reserves.filter((row) => row.supplied > 0n) : [];
  const debtRows = market ? market.reserves.filter((row) => row.debt > 0n) : [];
  if (hint) {
    hint.textContent = market
      ? `${suppliedRows.length} supplied · ${debtRows.length} borrowed`
      : (aaveLoadNote ? "" : "Loading…");
  }
  pos.replaceChildren();
  if (!market) {
    pos.append(aaveEmpty(aaveLoadNote ? "Aave is not loaded." : "Reading Aave…"));
    return;
  }
  pos.append(aaveHeading("Supplied"));
  if (!suppliedRows.length) pos.append(aaveEmpty("Nothing supplied yet."));
  for (const row of suppliedRows) {
    pos.append(aavePos(
      row.symbol,
      aaveAmount(row.supplied, row.decimals, 6),
      `≈ ${aaveUsd(usdOf(row.supplied, row.price, row.decimals, priceDecimals))}`,
      row.enabledAsCollateral ? "Collateral on" : "Collateral off",
      () => pickAaveAsset("withdraw", row.id),
    ));
  }
  pos.append(aaveHeading("Borrowed"));
  if (!debtRows.length) pos.append(aaveEmpty("No debt."));
  for (const row of debtRows) {
    pos.append(aavePos(
      row.symbol,
      aaveAmount(row.debt, row.decimals, 6),
      `~${rateToPercent(row.drawnRateRay)} APR`,
      `≈ ${aaveUsd(usdOf(row.debt, row.price, row.decimals, priceDecimals))}`,
      () => pickAaveAsset("repay", row.id),
    ));
  }
  pos.append(aaveHeading("In this wallet"));
  pos.append(aavePos("ETH", aaveAmount(market.ethBalance, 18), "Plain ETH", "", null));
  for (const row of market.reserves.filter((item) => item.walletBalance > 0n)) {
    const click = row.collateral && row.collateralFactorBps > 0 ? () => pickAaveAsset("supply", row.id) : null;
    pos.append(aavePos(
      row.symbol,
      aaveAmount(row.walletBalance, row.decimals, 6),
      row.id === 0 ? "Wrapped ETH" : "",
      "",
      click,
    ));
  }
}

function paintAaveMarkets(market) {
  const box = $("aave-markets");
  const hint = $("aave-market-hint");
  if (!box) return;
  const borrowList = market ? market.reserves.filter((row) => row.canBorrow) : [];
  if (hint) hint.textContent = market ? `${borrowList.length} assets you can borrow` : "";
  box.replaceChildren();
  if (!market) {
    box.append(aaveEmpty(aaveLoadNote ? "Aave is not loaded." : "Reading Aave…"));
    return;
  }
  for (const row of borrowList) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "aave-market";
    button.append(aaveMark(row.symbol));
    const copy = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = row.symbol;
    const rate = document.createElement("small");
    rate.textContent = `${rateToPercent(row.drawnRateRay)} · ${aaveRoomLabel(row)}`;
    copy.append(name, rate);
    button.append(copy);
    button.addEventListener("click", () => pickAaveAsset("borrow", row.id));
    box.append(button);
  }
}

function paintAaveRisk(market) {
  const box = $("aave-risk");
  if (!box) return;
  box.replaceChildren();
  const warn = document.createElement("div");
  warn.className = "aave-warn";
  const title = document.createElement("p");
  title.className = "aave-k";
  title.textContent = "Liquidation risk";
  const first = document.createElement("p");
  first.textContent = "If the health factor falls below 1.00 your collateral can be liquidated, with a penalty. Prices move, interest accrues every block, and your rate can change. Borrowing a volatile asset (WETH, WBTC, cbBTC) against other collateral adds price risk both ways.";
  const second = document.createElement("p");
  second.textContent = "This wallet blocks a borrow or withdrawal that would leave the health factor under 1.5, and offers at most 90% of the remaining borrow cap or pool liquidity. Staying safe afterwards is up to you. Every step is a separate Ethereum transaction and pays gas. This has not been tested with real funds, so start small.";
  warn.append(title, first, second);
  const explain = document.createElement("p");
  explain.className = "aave-fine";
  explain.textContent = "Health factor is your collateral, weighted by each asset's collateral factor, divided by your debt. 1.00 is the liquidation line. Higher is safer.";
  box.append(warn, explain);
  if (!market) return;
  box.append(aaveDetail("Risk premium on borrows", `+${(market.account.riskPremiumBps / 100).toFixed(2)}%`));
  box.append(aaveHeading("Collateral factors and supply room"));
  for (const row of market.reserves.filter((item) => item.collateral && (item.collateralFactorBps > 0 || item.supplied > 0n))) {
    const room = aaveNoCap(row.supplyRoom) ? "no cap" : aaveAmount(row.supplyRoom, row.decimals, 2);
    box.append(aaveDetail(row.symbol, `${(row.collateralFactorBps / 100).toFixed(0)}% · room ${room}`));
  }
  box.append(aaveHeading("Borrow limits"));
  for (const row of market.reserves.filter((item) => item.canBorrow)) {
    box.append(aaveDetail(row.symbol, `${aaveRoomLabel(row)} · ~${rateToPercent(row.drawnRateRay)} APR`));
  }
}

function aaveDetail(label, value) {
  const row = document.createElement("p");
  row.className = "aave-row";
  const name = document.createElement("span");
  name.textContent = label;
  const strong = document.createElement("strong");
  strong.textContent = value;
  row.append(name, strong);
  return row;
}

function paintAave() {
  if (!$("aave-assets") || !$("aave-health")) return;
  const market = aaveMarket;
  for (const button of document.querySelectorAll("#wpage-aave [data-aave-action]")) {
    button.setAttribute("aria-selected", button.dataset.aaveAction === aaveAction ? "true" : "false");
  }
  const { choices } = aaveSelection();
  const assets = $("aave-assets");
  assets.replaceChildren();
  if (!choices.length) {
    assets.append(aaveEmpty(!market
      ? (aaveLoadNote ? "Nothing available yet." : "Loading assets…")
      : aaveAction === "repay" ? "You have no debt on this Spoke." : "Nothing available yet."));
  } else {
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "aave-asset";
      button.setAttribute("role", "option");
      button.dataset.key = choice.key;
      button.setAttribute("aria-selected", choice.key === aaveAssetKey ? "true" : "false");
      button.append(aaveMark(choice.symbol));
      const copy = document.createElement("span");
      const name = document.createElement("strong");
      name.textContent = choice.symbol;
      const sub = document.createElement("small");
      sub.textContent = choice.sub;
      copy.append(name, sub);
      button.append(copy);
      button.addEventListener("click", () => {
        aaveAssetKey = choice.key;
        aaveFull = false;
        $("aave-amount").value = "";
        clearAaveActionError();
        clearAaveReview();
        paintAave();
      });
      assets.append(button);
    }
  }
  const hf = market ? market.account.healthFactorWad : null;
  const health = $("aave-health");
  health.textContent = market ? formatHealth(hf) : "—";
  health.classList.remove("is-ok", "is-mid", "is-bad", "is-none");
  health.classList.add(market ? aaveHealthClass(hf) : "is-none");
  const badge = $("aave-badge");
  if (badge) {
    const info = market ? aaveBadge(hf) : { label: "No debt", cls: "is-none" };
    badge.textContent = info.label;
    badge.className = `aave-badge ${info.cls}`;
  }
  const priceDecimals = market ? market.priceDecimals : 8;
  let suppliedUsd = 0;
  if (market) {
    for (const row of market.reserves) {
      if (row.supplied > 0n) suppliedUsd += usdOf(row.supplied, row.price, row.decimals, priceDecimals);
    }
  }
  const debtUsd = market ? Number(market.account.totalDebtValueRay / 10n ** 45n) / 10 ** priceDecimals : 0;
  const canUsd = market ? Number(safeBorrowHeadroomValue(market) / 10n ** 18n) / 10 ** priceDecimals : 0;
  const collateralUsd = market ? Number(market.account.totalCollateralValue / 10n ** 18n) / 10 ** priceDecimals : 0;
  $("aave-supplied").textContent = market ? aaveUsd(suppliedUsd) : "—";
  $("aave-borrowed").textContent = market ? aaveUsd(debtUsd) : "—";
  $("aave-can").textContent = market ? aaveUsd(canUsd) : "—";
  $("aave-collateral").textContent = market
    ? `Can borrow is the most that keeps the health factor at 1.5. Collateral counted by Aave is ${aaveUsd(collateralUsd)}.`
    : "Can borrow is the most that keeps the health factor at 1.5.";
  paintAavePositions(market, priceDecimals);
  paintAaveMarkets(market);
  paintAaveRisk(market);
  const spoke = $("aave-spoke");
  const hub = $("aave-hub");
  if (spoke) {
    spoke.textContent = shortAddress(AAVE_MAIN_SPOKE);
    spoke.title = AAVE_MAIN_SPOKE;
  }
  if (hub) {
    hub.textContent = shortAddress(AAVE_CORE_HUB);
    hub.title = AAVE_CORE_HUB;
  }
  paintAaveLive();
}

async function loadAavePage() {
  const error = $("aave-error");
  aaveLoadNote = "";
  if (error) error.textContent = "";
  const refresh = $("aave-refresh");
  if (!session || !session.evmAddress) {
    aaveMarket = null;
    showAaveProblem("This wallet has no Ethereum account. Aave needs the account from the recovery phrase.");
    paintAave();
    return;
  }
  if (refresh) {
    refresh.disabled = true;
    refresh.textContent = "Loading…";
  }
  if (!aaveMarket) paintAave();
  try {
    aaveMarket = await loadAaveMarket(session.evmAddress);
    clearAaveReview();
    paintAave();
    if (aaveMarket.skipped.length && $("aave-status")) {
      $("aave-status").textContent = `Aave no longer lists ${aaveMarket.skipped.join(", ")} at the expected id, so it is hidden.`;
    }
  } catch (err) {
    aaveMarket = null;
    showAaveProblem(err.message);
    paintAave();
  } finally {
    if (refresh) {
      refresh.disabled = false;
      refresh.textContent = "Refresh";
    }
  }
}

function fillAaveMax() {
  const market = aaveMarket;
  const { selected } = aaveSelection();
  const reserve = selected ? selected.reserve : null;
  if (!market || !reserve) return;
  const fromEth = aaveAction === "supply" && selected.key === "eth";
  let raw = 0n;
  let full = false;
  if (aaveAction === "supply") raw = fromEth ? maxWrappableEth(market) : reserve.walletBalance;
  else if (aaveAction === "withdraw") {
    raw = maxSafeWithdraw(market, reserve);
    full = raw >= reserve.supplied;
  } else if (aaveAction === "borrow") raw = maxSafeBorrow(market, reserve);
  else {
    raw = reserve.debt;
    full = true;
  }
  $("aave-amount").value = raw > 0n ? formatUnits(raw, reserve.decimals) : "";
  aaveFull = full;
  clearAaveReview();
  paintAaveLive();
}

async function reviewAave() {
  const error = $("aave-error");
  clearAaveActionError();
  const status = $("aave-status");
  if (status) status.textContent = "";
  const { selected } = aaveSelection();
  const reserve = selected ? selected.reserve : null;
  if (!aaveMarket || !reserve || !session || !session.evmAddress) return;
  if (!$("aave-ack").checked) {
    if (error) error.textContent = "Tick the box to confirm you understand the liquidation risk.";
    return;
  }
  const fromEth = aaveAction === "supply" && selected.key === "eth";
  const isWeth = reserve.id === 0;
  let raw;
  try {
    raw = parseAaveAmount($("aave-amount").value, reserve.decimals);
    if (raw <= 0n) throw new Error("Enter an amount greater than 0.");
  } catch (err) {
    if (error) error.textContent = err.message;
    return;
  }
  aavePlanning = true;
  paintAaveLive();
  try {
    const owner = session.evmAddress;
    const sym = reserve.symbol;
    const typed = $("aave-amount").value.trim();
    const unwrap = Boolean($("aave-unwrap").checked);
    let steps;
    let rows;
    let title;
    let done;
    if (aaveAction === "supply") {
      steps = await planSupply(owner, aaveMarket, reserve, raw, fromEth);
      title = "Confirm supply";
      rows = [
        ["Supply", fromEth ? `${typed} ETH (wrapped to WETH, then supplied as WETH)` : `${typed} ${sym}`],
        ["Collateral", `${sym} will be enabled as collateral`],
        ["Collateral factor", `${(reserve.collateralFactorBps / 100).toFixed(0)}%`],
      ];
      done = `${typed} ${fromEth ? "ETH" : sym} supplied to Aave v4${fromEth ? " as WETH" : ""}.`;
    } else if (aaveAction === "borrow") {
      const toEth = unwrap && isWeth;
      steps = planBorrow(owner, aaveMarket, reserve, raw, toEth);
      title = "Confirm borrow";
      rows = [
        ["Borrow", `${typed} ${sym}${toEth ? " (unwrapped to ETH)" : ""}`],
        ["Health factor after", formatHealth(healthAfterBorrow(aaveMarket, reserve, raw))],
        ["Variable rate", `~${rateToPercent(reserve.drawnRateRay)} APR + ${(aaveMarket.account.riskPremiumBps / 100).toFixed(2)}% risk premium`],
      ];
      done = `${typed} ${sym} borrowed${toEth ? " and unwrapped to ETH" : ""}.`;
    } else if (aaveAction === "repay") {
      const full = aaveFull || raw >= reserve.debt;
      steps = await planRepay(owner, aaveMarket, reserve, raw > reserve.debt ? reserve.debt : raw, full);
      title = "Confirm repayment";
      rows = [
        ["Repay", full ? `All ${sym} debt (~${aaveAmount(reserve.debt, reserve.decimals, 8)} ${sym})` : `${typed} ${sym}`],
        ["Health factor after", formatHealth(healthAfterRepay(aaveMarket, reserve, full ? reserve.debt : raw))],
        ["Paid from", isWeth ? "WETH in this wallet. ETH is wrapped first if needed." : `${sym} in this wallet`],
      ];
      done = full ? `${sym} debt repaid.` : `${typed} ${sym} repaid.`;
    } else {
      const full = aaveFull || raw >= reserve.supplied;
      const toEth = unwrap && isWeth;
      steps = planWithdraw(owner, aaveMarket, reserve, raw, full, toEth);
      title = "Confirm withdrawal";
      rows = [
        ["Withdraw", `${full ? `All ${sym} (${aaveAmount(reserve.supplied, reserve.decimals)})` : `${typed} ${sym}`}${toEth ? " (unwrapped to ETH)" : ""}`],
        ["Health factor after", formatHealth(healthAfterWithdraw(aaveMarket, reserve, full ? reserve.supplied : raw))],
      ];
      done = `${typed} ${sym} withdrawn from Aave v4${toEth ? " and unwrapped to ETH" : ""}.`;
    }
    rows.push(
      ["Transactions", `${steps.length}: ${steps.map((step) => step.label).join(" → ")}`],
      ["Contract", `Aave v4 Main Spoke ${shortAddress(AAVE_MAIN_SPOKE)}`],
      ["Network fee", "Paid in ETH for every transaction above. Estimated when each one is sent."],
    );
    aavePending = { steps, done };
    const box = $("aave-review-rows");
    box.replaceChildren();
    for (const [label, value] of rows) {
      const line = document.createElement("p");
      line.className = "aave-line";
      const name = document.createElement("span");
      name.textContent = label;
      const strong = document.createElement("strong");
      strong.textContent = value;
      line.append(name, strong);
      box.append(line);
    }
    $("aave-review-title").textContent = title;
    $("aave-review").hidden = false;
    $("aave-go").hidden = true;
  } catch (err) {
    if (error) error.textContent = err.message;
  } finally {
    aavePlanning = false;
    paintAaveLive();
  }
}

async function runAave() {
  const error = $("aave-error");
  if (error) error.textContent = "";
  if (!aavePending || !aavePending.steps.length) return;
  const steps = aavePending.steps;
  const done = aavePending.done;
  const go = $("aave-review-go");
  if (go) go.disabled = true;
  let sent = 0;
  try {
    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      $("aave-status").textContent = `${step.label} (${i + 1} of ${steps.length})`;
      const hash = await vaultCall("sendEvmCall", {
        to: step.to,
        data: step.data,
        value: step.value || 0n,
        chain: "ethereum",
      });
      await waitEvmReceipt({ hash, chain: "ethereum" });
      sent = i + 1;
    }
    $("aave-status").textContent = done || "Done.";
    $("aave-amount").value = "";
    aaveFull = false;
    clearAaveReview();
    await loadAavePage();
    await refreshWallet();
  } catch (err) {
    const earlier = sent > 0 ? ` ${sent} earlier step${sent === 1 ? "" : "s"} already went through. Check the position before retrying.` : "";
    await loadAavePage();
    if (error) error.textContent = `${err.message}${earlier}`;
  } finally {
    if (go) go.disabled = false;
  }
}

function trimAmount(value) {
  if (!Number.isFinite(Number(value)) || Number(value) <= 0) return "0";
  return Number(value).toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
}

function displayAmount(value) {
  if (value == null) return "0";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "object") {
    if (value.str) return String(value.str);
    if (value.E8 != null) return formatE8(BigInt(value.E8));
  }
  return "0";
}

function poolSpot(marketData) {
  const pool = marketData?.liquidityPool || marketData?.liquidity;
  if (!pool) return null;
  const wart = Number(displayAmount(pool.wart || pool.WART));
  const asset = Number(displayAmount(pool.asset));
  if (!Number.isFinite(wart) || !Number.isFinite(asset) || asset <= 0) return null;
  return wart / asset;
}

function paintDexMode() {
  const market = swapDexMode === "market";
  const pool = swapDexMode === "pool";
  for (const button of document.querySelectorAll("#swap-dex-chips [data-dex-mode]")) {
    button.classList.toggle("swap-chip-btn--active", button.dataset.dexMode === swapDexMode);
  }
  $("swap-title").textContent = pool ? "Pool" : market ? "Market" : "Limit";
  $("swap-subtitle").textContent = market
    ? "Market fills a limit at the pool spot."
    : pool
      ? "Add or remove liquidity."
      : "A limit rests until it fills or you cancel it.";
  $("swap-form").hidden = pool;
  $("swap-pool").hidden = !pool;
  $("swap-price-row").hidden = market || pool;
  if (!marketReview.swap) $("swap-button").textContent = market ? "Review market" : "Review swap";
}

async function submitDexSwap(event) {
  if (swapDexMode === "pool") {
    event.preventDefault();
    return;
  }
  if (swapDexMode === "market" && !marketReview.swap) {
    event.preventDefault();
    $("swap-error").textContent = "";
    try {
      const asset = selectedSwapAsset();
      const data = await nodeGet(`dex/market/${asset.hash}`);
      const spot = poolSpot(data);
      if (!(spot > 0)) throw new Error("This pool has no spot price yet.");
      $("swap-price").value = trimAmount(spot);
    } catch (error) {
      $("swap-error").textContent = error.message;
      return;
    }
  }
  return reviewMarket(event, swapSpec());
}

function paintSwapPage() {
  const chain = selectedChain();
  const other = chain === "ethereum" || chain === "bitcoin" || chain === "hemi" || chain === "solana";
  $("swap-defi").hidden = other;
  $("swap-chain").hidden = !other;
  if (!other) {
    paintDexMode();
    if (chain === "mainnet") $("swap-error").textContent = "Native swap, liquidity, and mint are on the DeFi testnet. Switch with the network pill.";
    return;
  }
  if (chain === "bitcoin") chainForm.mode = "tunnel";
  paintChainSwap();
}

function tunnelChoices(chain) {
  if (chain === "ethereum") return [["hemi", "Hemi"], ["solana", "Solana"]];
  if (chain === "hemi") return [["btc", "Bitcoin"], ["eth", "ETH"]];
  if (chain === "solana") return [["bitcoin", "Bitcoin"], ["ethereum", "Ethereum"]];
  return [["hemi", "Hemi"]];
}

function holdingTokens(chain) {
  return (HOLDINGS[chain] || []).map((token) => ({
    ...token,
    id: `${chain}:${token.native ? "native" : (token.address || token.mint)}`,
    network: chain,
    address: token.native ? "native" : (token.address || token.mint),
  }));
}

function showChainPicks(chain, mode, venue, target) {
  if (mode === "tunnel") return (chain === "ethereum" && target === "solana") || (chain === "solana" && target === "ethereum");
  if (chain === "hemi" && venue === "stargate") return false;
  return chain === "ethereum" || chain === "hemi" || chain === "solana";
}

function chainUsesSlippage(chain, mode, venue, target) {
  if (mode === "swap" && chain !== "bitcoin" && !(chain === "hemi" && venue === "stargate")) return true;
  return mode === "tunnel" && ((chain === "ethereum" && target === "solana") || (chain === "solana" && target === "ethereum"));
}

function chainModel() {
  const chain = selectedChain();
  if (chain === "bitcoin") chainForm.mode = "tunnel";
  const mode = chainForm.mode === "tunnel" ? "tunnel" : "swap";
  const choices = tunnelChoices(chain);
  if (!choices.some(([id]) => id === chainForm.target)) chainForm.target = choices[0][0];
  const target = chainForm.target;
  const venue = chainForm.venue === "sushi" ? "sushi" : "stargate";
  const direction = chainForm.direction === "withdraw" ? "withdraw" : "deposit";
  const locked = lockedSwapRoute({ chain, mode, venue, target, direction });
  const routed = tunnelEnds({ chain, mode, target, direction });
  const jupTunnel = mode === "tunnel" && ((chain === "solana" && target === "ethereum") || (chain === "ethereum" && target === "solana"));
  const jupPair = jupTunnel ? jupTunnelPair({
    page: chain === "solana" ? "solana" : "ethereum",
    payId: chainForm.payId,
    receiveId: chainForm.receiveId,
    ethereum: JUP_BRIDGE.filter((row) => row.network === "ethereum"),
    solana: JUP_BRIDGE.filter((row) => row.network === "solana"),
  }) : null;
  const tokens = chain === "bitcoin" ? [] : holdingTokens(chain);
  const picks = showChainPicks(chain, mode, venue, target);
  const pay = jupPair?.pay || tokens.find((token) => token.id === chainForm.payId) || tokens[0] || null;
  const receive = jupPair?.receive || counterpartToken(tokens, pay, chainForm.receiveId, chain) || null;
  if (pay?.id) chainForm.payId = pay.id;
  if (receive?.id) chainForm.receiveId = receive.id;
  const ends = jupPair ? {
    payChain: jupPair.pay.network === "ethereum" ? "Ethereum" : "Solana",
    receiveChain: jupPair.receive.network === "ethereum" ? "Ethereum" : "Solana",
    subtitle: `${jupPair.pay.network === "ethereum" ? "Ethereum" : "Solana"} → ${jupPair.receive.network === "ethereum" ? "Ethereum" : "Solana"}`,
  } : routed;
  const hint = jupPair
    ? "Jupiter moves ETH, SOL, USDC, and USDT between Ethereum and Solana."
    : locked
      ? locked.hint
      : chain === "hemi" && mode === "swap" && venue === "sushi"
        ? "Sushi swaps the assets you pick on Hemi. This stays on Hemi."
        : mode === "swap"
          ? "A market swap. The amount you receive is an estimate until you confirm."
          : "A tunnel moves the same coin to the other network.";
  return {
    chain,
    mode,
    venue,
    target,
    direction,
    locked,
    picks,
    pay,
    receive,
    tokens,
    ends,
    hint,
    choices,
    jupPair,
    payLabel: locked?.pay.symbol || pay?.symbol || "ETH",
    receiveLabel: locked?.receive.symbol || receive?.symbol || "ETH",
    subtitle: ends?.subtitle || locked?.subtitle || `${locked?.pay.symbol || pay?.symbol || ""} → ${locked?.receive.symbol || receive?.symbol || ""}`,
  };
}

const SWAP_MARKS = new Set(["wart", "eth", "btc", "hemi", "sol", "usdc", "usdt", "wbtc", "jup", "vusd"]);

function chainMarkKey(network) {
  const key = String(network || "").toLowerCase();
  if (key === "ethereum" || key === "eth") return "eth";
  if (key === "bitcoin" || key === "btc") return "btc";
  if (key === "hemi") return "hemi";
  if (key === "solana" || key === "sol") return "sol";
  if (key === "warthog" || key === "wart" || key === "mainnet" || key === "defi") return "wart";
  return "";
}

function chainTitle(network) {
  const key = chainMarkKey(network);
  if (key === "eth") return "Ethereum";
  if (key === "btc") return "Bitcoin";
  if (key === "hemi") return "Hemi";
  if (key === "sol") return "Solana";
  if (key === "wart") return "Warthog";
  return "";
}

function swapFace(row) {
  const symbol = String(row?.symbol || "");
  const upper = symbol.toUpperCase();
  const raw = String(row?.mark || "");
  let mark = "";
  if (SWAP_MARKS.has(raw.toLowerCase())) mark = raw.toLowerCase();
  else if (raw === "HEMIETH" || upper === "ETH") mark = "eth";
  else if (raw === "HEMIBTC" || upper === "HEMIBTC") mark = "btc";
  else if (upper === "BTC") mark = "btc";
  else if (upper === "SOL") mark = "sol";
  else if (upper === "HEMI") mark = "hemi";
  else if (upper === "WART") mark = "wart";
  else if (upper === "USDC") mark = "usdc";
  else if (upper === "USDT") mark = "usdt";
  else if (upper === "WBTC") mark = "wbtc";
  else if (upper === "JUP") mark = "jup";
  else if (upper === "VUSD") mark = "vusd";
  const chain = chainMarkKey(row?.network || row?.chain || "");
  const letter = mark ? "" : (row?.letter || upper.slice(0, 1) || "?");
  return {
    id: row?.id || "",
    symbol,
    mark,
    letter,
    color: row?.color || "#3f3f46",
    chain: chain && chain !== mark ? chain : "",
    chainLabel: row?.chainLabel || chainTitle(row?.network || row?.chain || ""),
  };
}

function markCluster(face) {
  const wrap = document.createElement("span");
  wrap.className = "swap-token-marks";
  const token = document.createElement("span");
  token.className = "net-mark";
  token.setAttribute("aria-hidden", "true");
  if (face.mark) token.dataset.mark = face.mark;
  else {
    token.classList.add("is-letter");
    token.style.background = face.color || "#3f3f46";
    token.textContent = face.letter || "?";
  }
  wrap.append(token);
  if (face.chain) {
    const chain = document.createElement("span");
    chain.className = "net-mark swap-chain-mark";
    chain.dataset.mark = face.chain;
    chain.setAttribute("aria-hidden", "true");
    wrap.append(chain);
  }
  return wrap;
}

function bindMarkMenu(id, onPick) {
  const host = $(id);
  if (!host || host.dataset.menu === "1") return;
  host.dataset.menu = "1";
  host.addEventListener("click", (event) => {
    const option = event.target.closest("[data-mark-value]");
    if (option && host.contains(option)) {
      host.classList.remove("is-open");
      const button = host.querySelector(".swap-token-btn");
      if (button) button.setAttribute("aria-expanded", "false");
      const next = option.dataset.markValue || "";
      if (next && next !== host.dataset.value) onPick(next);
      return;
    }
    const button = event.target.closest(".swap-token-btn");
    if (!button || button.disabled || !host.contains(button)) return;
    const was = host.classList.contains("is-open");
    closePopovers();
    if (!was) {
      host.classList.add("is-open");
      button.setAttribute("aria-expanded", "true");
    }
  });
}

function paintMarkMenu(host, spec) {
  if (!host) return;
  const rows = Array.isArray(spec.rows) ? spec.rows : [];
  const faces = rows.map((row) => swapFace(row));
  const disabled = Boolean(spec.disabled) || faces.length < 2;
  const sig = `${disabled ? "1" : "0"}:${faces.map((row) => [row.id, row.symbol, row.mark, row.chain, row.chainLabel].join("~")).join("|")}`;
  const picked = faces.find((row) => row.id === spec.value) || faces[0] || swapFace({ symbol: spec.empty || "" });
  if (host.dataset.sig !== sig) {
    host.dataset.sig = sig;
    host.classList.remove("is-open");
    host.replaceChildren();
    host.classList.add("swap-token-menu");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swap-token-btn";
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", spec.label || "Token");
    const sym = document.createElement("span");
    sym.className = "swap-token-sym";
    const chev = document.createElement("span");
    chev.className = "swap-token-chevron";
    chev.setAttribute("aria-hidden", "true");
    chev.textContent = "▾";
    button.append(markCluster(picked), sym, chev);
    host.append(button);
    if (!disabled) {
      const list = document.createElement("div");
      list.className = "swap-token-list";
      list.role = "listbox";
      list.setAttribute("aria-label", spec.label || "Token");
      for (const face of faces) {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "swap-token-option";
        option.role = "option";
        option.dataset.markValue = face.id;
        const copy = document.createElement("span");
        copy.className = "swap-token-copy";
        const name = document.createElement("span");
        name.textContent = face.symbol;
        copy.append(name);
        if (face.chainLabel) {
          const sub = document.createElement("span");
          sub.className = "swap-token-chain";
          sub.textContent = face.chainLabel;
          copy.append(sub);
        }
        option.append(markCluster(face), copy);
        list.append(option);
      }
      host.append(list);
    }
  }
  host.dataset.value = picked.id || "";
  const button = host.querySelector(".swap-token-btn");
  button.disabled = disabled;
  const chevron = button.querySelector(".swap-token-chevron");
  if (chevron) chevron.hidden = disabled;
  const current = button.querySelector(".swap-token-marks");
  const next = markCluster(picked);
  if (current) current.replaceWith(next);
  else button.prepend(next);
  button.querySelector(".swap-token-sym").textContent = picked.symbol;
  host.querySelectorAll(".swap-token-option").forEach((option) => {
    const on = option.dataset.markValue === picked.id;
    option.classList.toggle("is-on", on);
    option.setAttribute("aria-selected", on ? "true" : "false");
  });
  if (disabled) {
    host.classList.remove("is-open");
    button.setAttribute("aria-expanded", "false");
  }
}

function paintChainChips(model) {
  const host = $("chain-swap-chips");
  host.replaceChildren();
  const add = (label, attrs, active) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `swap-chip-btn${active ? " swap-chip-btn--active" : ""}`;
    const markId = attrs.chainTarget ? chainMarkKey(attrs.chainTarget) : "";
    if (markId) {
      const mark = document.createElement("span");
      mark.className = "net-mark swap-chip-mark";
      mark.dataset.mark = markId;
      mark.setAttribute("aria-hidden", "true");
      button.append(mark);
    }
    button.append(document.createTextNode(label));
    Object.assign(button.dataset, attrs);
    host.append(button);
  };
  if (model.chain !== "bitcoin") add("Swap", { chainMode: "swap" }, model.mode === "swap");
  add("Tunnel", { chainMode: "tunnel" }, model.mode === "tunnel");
  if (model.mode === "tunnel") {
    if (model.choices.length === 1) {
      const span = document.createElement("span");
      span.className = "swap-chip-btn swap-chip-btn--active";
      const markId = chainMarkKey(model.choices[0][0]);
      if (markId) {
        const mark = document.createElement("span");
        mark.className = "net-mark swap-chip-mark";
        mark.dataset.mark = markId;
        mark.setAttribute("aria-hidden", "true");
        span.append(mark);
      }
      span.append(document.createTextNode(`To ${model.ends?.receiveChain || model.choices[0][1]}`));
      host.append(span);
    } else {
      for (const [id, label] of model.choices) add(label, { chainTarget: id }, model.target === id);
    }
  }
  if (model.chain === "hemi" && model.mode === "swap") {
    add("Stargate", { chainVenue: "stargate" }, model.venue === "stargate");
    add("Sushi", { chainVenue: "sushi" }, model.venue === "sushi");
  }
}

function paintChainSlip(model) {
  const show = chainUsesSlippage(model.chain, model.mode, model.venue, model.target);
  $("chain-swap-slip").hidden = !show;
  for (const button of document.querySelectorAll("#chain-swap-slip [data-chain-slip]")) {
    button.classList.toggle("swap-chip-btn--active", Number(button.dataset.chainSlip) === chainForm.slippage);
  }
}

function paintChainSummary(model, route) {
  const network = model.ends?.subtitle || CHAIN_VIEW[model.chain]?.label || model.chain;
  $("chain-swap-summary").textContent = route
    ? `Route · ${route}. Network · ${network}.`
    : `Network · ${network}. Enter an amount for a quote.`;
}

function closeChainConfirm() {
  $("chain-swap-confirm").hidden = true;
}

async function erc20Balance(chain, token, owner) {
  const row = EVM_RPC[chain];
  const data = `0x70a08231${owner.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
  return BigInt(await jsonRpc(row.url, "eth_call", [{ to: token, data }, "latest"]));
}

async function chainPayBalance(model) {
  if (!session) return null;
  const locked = model.locked;
  if (locked && locked.pay.symbol === "BTC") {
    if (!session.btcAddress) return null;
    const read = await readNativeBalance("bitcoin", session.btcAddress);
    return { raw: read.amount, decimals: 8, symbol: "BTC" };
  }
  if (locked && locked.pay.symbol === "hemiBTC") {
    if (!session.evmAddress) return null;
    const token = (HOLDINGS.hemi || []).find((row) => row.symbol === "hemiBTC");
    return { raw: await erc20Balance("hemi", token.address, session.evmAddress), decimals: 8, symbol: "hemiBTC" };
  }
  if (locked && locked.pay.symbol === "ETH" && locked.payNetwork === "Ethereum") {
    if (!session.evmAddress) return null;
    const read = await readNativeBalance("ethereum", session.evmAddress);
    return { raw: read.amount, decimals: 18, symbol: "ETH" };
  }
  if (locked && locked.pay.symbol === "ETH" && locked.payNetwork === "Hemi") {
    if (!session.evmAddress) return null;
    const read = await readNativeBalance("hemi", session.evmAddress);
    return { raw: read.amount, decimals: 18, symbol: "ETH" };
  }
  if (locked && locked.pay.symbol === "SOL") {
    if (!session.solAddress) return null;
    const read = await readNativeBalance("solana", session.solAddress);
    return { raw: read.amount, decimals: 9, symbol: "SOL" };
  }
  const pay = model.pay;
  if (!pay) return null;
  const network = pay.network || model.chain;
  const owner = network === "solana" ? session.solAddress : session.evmAddress;
  if (!owner) return null;
  if (pay.native) {
    const read = await readNativeBalance(network, owner);
    return { raw: read.amount, decimals: pay.decimals, symbol: pay.symbol };
  }
  if (network === "solana") {
    const result = await jsonRpc(SOL_RPC, "getTokenAccountsByOwner", [owner, { mint: pay.address }, { encoding: "jsonParsed" }]);
    let sum = 0n;
    for (const item of result?.value || []) {
      const raw = item?.account?.data?.parsed?.info?.tokenAmount?.amount;
      if (raw) sum += BigInt(raw);
    }
    return { raw: sum, decimals: pay.decimals, symbol: pay.symbol };
  }
  return { raw: await erc20Balance(network, pay.address, owner), decimals: pay.decimals, symbol: pay.symbol };
}

async function chainQuote(model, amountText) {
  const amountNum = Number(amountText);
  const described = () => ({ outText: trimAmount(amountNum), route: model.hint });
  if (!chainUsesSlippage(model.chain, model.mode, model.venue, model.target)) return described();
  const decimals = model.pay?.decimals ?? 18;
  const raw = parseUnits(amountText, decimals);
  if (raw == null || raw <= 0n) throw new Error("Enter an amount.");
  if (model.jupPair) {
    if (!session?.evmAddress || !session?.solAddress) throw new Error("This tunnel needs the Ethereum and Solana addresses from a recovery phrase.");
    const quote = await quoteJupBridge({
      pay: model.jupPair.pay,
      receive: model.jupPair.receive,
      amount: raw,
      ethAddress: session.evmAddress,
      solAddress: session.solAddress,
      slippageBps: chainForm.slippage,
    });
    return {
      outText: formatUnits(BigInt(quote.outAmount), model.jupPair.receive.decimals),
      route: `Jupiter · ${quote.route}`,
    };
  }
  if (model.chain === "solana" && model.mode === "swap") {
    const inputMint = model.pay.native ? WSOL_MINT : model.pay.address;
    const outputMint = model.receive.native ? WSOL_MINT : model.receive.address;
    const quote = await quoteJupiter({ inputMint, outputMint, amount: raw, slippageBps: chainForm.slippage });
    return { outText: formatUnits(BigInt(quote.outAmount), model.receive.decimals), route: quote.route };
  }
  if (model.chain === "ethereum" && model.mode === "swap") {
    const path = sushiPath(model.pay, model.receive, ETH_WETH);
    const data = encodeGetAmountsOut(raw, path);
    const hex = await jsonRpc(EVM_RPC.ethereum.url, "eth_call", [{ to: SUSHI_ROUTER, data }, "latest"]);
    const out = decodeAmountsOut(hex);
    if (out <= 0n) throw new Error("SushiSwap has no route for that pair.");
    return { outText: formatUnits(out, model.receive.decimals), route: "SushiSwap" };
  }
  if (model.chain === "hemi" && model.mode === "swap" && model.venue === "sushi") {
    if (!session?.evmAddress) throw new Error("Hemi needs a recovery phrase.");
    const quote = await quoteHemiSushi({
      tokenIn: model.pay.native ? HEMI_NATIVE : model.pay.address,
      tokenOut: model.receive.native ? HEMI_NATIVE : model.receive.address,
      amount: raw,
      slippageBps: chainForm.slippage,
      sender: session.evmAddress,
    });
    return { outText: formatUnits(BigInt(quote.outAmount), model.receive.decimals), route: "SushiSwap on Hemi" };
  }
  return described();
}

function scheduleChainQuote() {
  clearTimeout(chainQuoteTimer);
  const model = chainModel();
  const amount = $("chain-swap-amount").value.trim();
  if (!(Number(amount) > 0)) {
    $("chain-swap-out").textContent = "0";
    paintChainSummary(model, "");
    return;
  }
  $("chain-swap-out").textContent = "…";
  chainQuoteTimer = setTimeout(() => {
    const gen = ++chainQuoteGen;
    chainQuote(model, amount).then((quoted) => {
      if (gen !== chainQuoteGen) return;
      $("chain-swap-out").textContent = quoted.outText;
      $("chain-swap-error").textContent = "";
      paintChainSummary(model, quoted.route);
    }).catch((error) => {
      if (gen !== chainQuoteGen) return;
      $("chain-swap-out").textContent = "—";
      $("chain-swap-error").textContent = error.message;
      paintChainSummary(model, "");
    });
  }, 450);
}

function paintChainSwap() {
  const model = chainModel();
  const phrase = chainPhraseNote(model.chain);
  $("chain-swap-kicker").textContent = CHAIN_VIEW[model.chain]?.label || "Swap";
  $("chain-swap-title").textContent = model.mode === "swap" ? "Swap" : "Tunnel";
  $("chain-swap-sub").textContent = model.subtitle;
  $("chain-swap-go").textContent = model.mode === "swap" ? "Review swap" : "Review tunnel";
  $("chain-swap-hint").textContent = phrase || model.hint;
  $("chain-swap-receive-hint").textContent = model.ends
    ? model.ends.receiveChain
    : chainUsesSlippage(model.chain, model.mode, model.venue, model.target)
      ? `Estimate · ${chainForm.slippage / 100}% slip`
      : "Estimate";
  paintChainChips(model);
  paintChainSlip(model);
  const payChain = model.locked?.payNetwork || model.ends?.payChain || chainTitle(model.chain);
  const receiveChain = model.locked?.receiveNetwork || model.ends?.receiveChain || chainTitle(model.chain);
  const payRows = model.locked
    ? [{ id: "locked-pay", symbol: model.locked.pay.symbol, mark: model.locked.pay.mark, network: model.locked.payNetwork, chainLabel: payChain }]
    : model.jupPair
      ? JUP_BRIDGE.filter((row) => row.network === model.jupPair.pay.network).map((row) => ({ ...row, chainLabel: payChain }))
      : model.tokens.map((row) => ({ ...row, chainLabel: payChain }));
  const receiveRows = model.locked
    ? [{ id: "locked-receive", symbol: model.locked.receive.symbol, mark: model.locked.receive.mark, network: model.locked.receiveNetwork, chainLabel: receiveChain }]
    : model.jupPair
      ? JUP_BRIDGE.filter((row) => row.network === model.jupPair.receive.network).map((row) => ({ ...row, chainLabel: receiveChain }))
      : model.tokens.filter((token) => token.id !== model.pay?.id).map((row) => ({ ...row, chainLabel: receiveChain }));
  paintMarkMenu($("chain-swap-pay"), {
    rows: payRows,
    value: model.locked ? "locked-pay" : model.pay?.id,
    disabled: Boolean(model.locked),
    label: "Pay token",
  });
  paintMarkMenu($("chain-swap-receive"), {
    rows: receiveRows,
    value: model.locked ? "locked-receive" : model.receive?.id,
    disabled: Boolean(model.locked),
    label: "Receive token",
  });
  const gen = ++chainQuoteGen;
  chainAvailable = null;
  $("chain-swap-max").textContent = "Available …";
  chainPayBalance(model).then((row) => {
    if (gen !== chainQuoteGen) return;
    chainAvailable = row;
    $("chain-swap-max").textContent = row ? `${formatUnits(row.raw, row.decimals)} ${row.symbol} free` : "Available …";
  }).catch(() => {
    if (gen !== chainQuoteGen) return;
    $("chain-swap-max").textContent = "Available …";
  });
  scheduleChainQuote();
}

function chainPhraseNote(chain) {
  if (!session) return "Unlock the wallet to read a balance.";
  if ((chain === "ethereum" || chain === "hemi") && !session.evmAddress) return "Restore a 12 or 24 word phrase to open this network.";
  if (chain === "bitcoin" && !session.btcAddress) return "Restore a 12 or 24 word phrase to open Bitcoin.";
  if (chain === "solana" && !session.solAddress) return "Restore a 12 or 24 word phrase to open Solana.";
  return "";
}

function fillChainMax() {
  if (!chainAvailable || !(chainAvailable.raw > 0n)) return;
  $("chain-swap-amount").value = formatUnits(chainAvailable.raw, chainAvailable.decimals);
  closeChainConfirm();
  scheduleChainQuote();
}

function flipChainSwap() {
  const model = chainModel();
  if (model.locked || model.ends) chainForm.direction = model.direction === "withdraw" ? "deposit" : "withdraw";
  else if (model.pay && model.receive) {
    chainForm.payId = model.receive.id;
    chainForm.receiveId = model.pay.id;
  }
  closeChainConfirm();
  paintChainSwap();
}

function reviewChainSwap() {
  const amount = $("chain-swap-amount").value.trim();
  if (!(Number(amount) > 0)) {
    $("chain-swap-error").textContent = "Enter an amount.";
    return;
  }
  const model = chainModel();
  const out = $("chain-swap-out").textContent;
  if (out === "…" || out === "—") {
    $("chain-swap-error").textContent = $("chain-swap-error").textContent || "Wait for the quote.";
    return;
  }
  $("chain-swap-error").textContent = "";
  $("chain-swap-confirm").hidden = false;
  $("chain-swap-confirm-copy").textContent = `You pay ${amount} ${model.payLabel}. You receive about ${out} ${model.receiveLabel}. ${$("chain-swap-summary").textContent} This preview quotes the route and does not broadcast that swap.`;
}

function safeErrorText(error) {
  const message = error?.message || "SafeTrade did not answer.";
  if (/failed to fetch|networkerror|load failed/i.test(message)) return "SafeTrade did not answer.";
  if (/authz\.apikey_untrusted_ip|allow.?list|whitelist|ipv6|not allowed ip|ip address/i.test(message)) {
    return `SafeTrade accepts the call only from a trusted IPv4 (${message}).`;
  }
  return message;
}

function routesOn(network) {
  return SAFE_ROUTES.filter((route) => route.network === network);
}

function routeById(id) {
  return SAFE_ROUTES.find((route) => route.id === id) || null;
}

function currentSafePay() {
  return routeById(safeUi.payId) || routesOn(safeUi.network)[0] || null;
}

function partnerRoutes(pay) {
  if (!pay) return [];
  const seen = new Set();
  const out = [];
  for (const row of SAFE_ROUTES) {
    if (row.currency === pay.currency || seen.has(row.currency)) continue;
    if (!safePair(pay.currency, row.currency)) continue;
    const pick = SAFE_ROUTES.find((item) => item.currency === row.currency && item.network === safeUi.network)
      || SAFE_ROUTES.find((item) => item.currency === row.currency);
    if (!pick) continue;
    seen.add(row.currency);
    out.push(pick);
  }
  return out;
}

function currentSafeReceive() {
  const pay = currentSafePay();
  if (!pay) return null;
  if (safeUi.panel === "deposit" || safeUi.panel === "withdraw") return pay;
  const partners = partnerRoutes(pay);
  return partners.find((row) => row.id === safeUi.receiveId) || partners[0] || null;
}

function currentSafePair() {
  const pay = currentSafePay();
  const receive = currentSafeReceive();
  if (!pay || !receive || safeUi.panel === "deposit" || safeUi.panel === "withdraw") return null;
  return safePair(pay.currency, receive.currency);
}

function safeBalance(asset) {
  return safeRows.find((row) => row.asset === String(asset || "").toUpperCase()) || { asset, available: 0, locked: 0 };
}

const SAFE_NETWORKS = [
  { id: "Warthog", symbol: "Warthog", mark: "wart" },
  { id: "Ethereum", symbol: "Ethereum", mark: "eth" },
  { id: "Bitcoin", symbol: "Bitcoin", mark: "btc" },
  { id: "Solana", symbol: "Solana", mark: "sol" },
];

function safeReceiveText() {
  const pay = currentSafePay();
  const value = Number($("safe-amount").value);
  if (!(value > 0)) return "0";
  if (safeUi.panel === "deposit") return trimAmount(value);
  if (safeUi.panel === "withdraw" && pay) return trimAmount(Math.max(0, value - pay.fee));
  const pair = currentSafePair();
  if (!pair) return "—";
  if (safeUi.panel === "swap" && safeUi.slippage == null && safeUi.depth) {
    const fill = walkBook(safeUi.depth, pair.side, value, safeUi.last);
    if (!fill) return "—";
    return pair.side === "buy" ? trimAmount(fill.base) : trimAmount(fill.quote);
  }
  if (safeUi.panel === "limit") {
    const price = Number($("safe-price").value);
    if (!(price > 0)) return "0";
    return pair.side === "sell" ? trimAmount(value * price) : trimAmount(value / price);
  }
  if (!(safeUi.last > 0)) return "…";
  return pair.side === "buy" ? trimAmount(value / safeUi.last) : trimAmount(value * safeUi.last);
}

function paintSafeQuote() {
  const pay = currentSafePay();
  const receive = currentSafeReceive();
  const trading = safeUi.panel === "swap" || safeUi.panel === "limit";
  $("safe-receive-amount").textContent = safeReceiveText();
  $("safe-receive-hint").textContent = !trading
    ? (safeUi.panel === "deposit" ? "On SafeTrade" : "In this wallet · after the fee")
    : safeUi.panel === "limit"
      ? "If the limit fills, before the fee"
      : safeUi.slippage == null
        ? "Estimate · from the order book, before the fee"
        : "Estimate · at the last price, before the fee";
  const pair = currentSafePair();
  const lines = [];
  if (trading && pay && receive && !pair) lines.push(`SafeTrade has no ${pay.symbol}/${receive.symbol} market.`);
  if (safeUi.panel === "swap" && pair && safeUi.slippage != null && safeUi.last > 0) {
    const worst = safeSlippagePrice(safeUi.last, pair.side, safeUi.slippage, pair.market.pricePlaces);
    if (worst != null) lines.push(`Worst price ${worst} ${pair.market.quote}.`);
  }
  if (safeUi.panel === "swap" && pair && safeUi.slippage == null) {
    const value = Number($("safe-amount").value);
    const fill = safeUi.depth && value > 0 ? walkBook(safeUi.depth, pair.side, value, safeUi.last) : null;
    if (fill) lines.push(`Average ${trimAmount(fill.averagePrice)} ${pair.market.quote}. Slippage ${fill.slippageBps} bps.`);
    else lines.push("No price cap. The book average shows here before the order is sent.");
  }
  $("safe-summary").textContent = lines.join(" ");
  const spot = pay ? safeBalance(pay.symbol) : null;
  if (safeUi.panel === "deposit") {
    $("safe-free").textContent = safeUi.walletFree?.missing
      || (safeUi.walletFree ? `${safeUi.walletFree.text} ${pay?.symbol || ""} in this wallet` : "Checking the wallet balance.");
  } else if (!safeChecked) {
    $("safe-free").textContent = "Check balances first.";
  } else if (spot) {
    $("safe-free").textContent = spot.locked > 0
      ? `${trimAmount(spot.available)} ${pay.symbol} free · ${trimAmount(spot.locked)} locked`
      : `${trimAmount(spot.available)} ${pay.symbol} free`;
  }
}

function paintSafeChrome() {
  const pay = currentSafePay();
  const receive = currentSafeReceive();
  if (pay) safeUi.payId = pay.id;
  if (receive && safeUi.panel !== "deposit" && safeUi.panel !== "withdraw") safeUi.receiveId = receive.id;
  const trading = safeUi.panel === "swap" || safeUi.panel === "limit";
  $("safe-title").textContent = safeUi.panel === "limit" ? "Limit" : safeUi.panel === "swap" ? "Swap" : safeUi.panel === "deposit" ? "Deposit" : "Withdraw";
  paintMarkMenu($("safe-network"), { rows: SAFE_NETWORKS, value: safeUi.network, label: "SafeTrade network" });
  for (const button of document.querySelectorAll("#wpage-safetrade [data-safe-panel]")) {
    button.classList.toggle("swap-chip-btn--active", button.dataset.safePanel === safeUi.panel);
  }
  for (const button of document.querySelectorAll("#safe-slip [data-safe-slip]")) {
    const bps = button.dataset.safeSlip === "" ? null : Number(button.dataset.safeSlip);
    button.classList.toggle("swap-chip-btn--active", bps === safeUi.slippage);
  }
  paintMarkMenu($("safe-pay"), {
    rows: routesOn(safeUi.network).map((row) => ({ ...row, chainLabel: row.network })),
    value: pay?.id,
    label: "Pay asset",
  });
  $("safe-receive").hidden = !trading;
  if (!trading) $("safe-receive").classList.remove("is-open");
  if (trading) {
    paintMarkMenu($("safe-receive"), {
      rows: partnerRoutes(pay).map((row) => ({ ...row, chainLabel: row.network })),
      value: receive?.id,
      label: "Receive asset",
    });
  }
  $("safe-limit-row").hidden = safeUi.panel !== "limit";
  $("safe-withdraw-row").hidden = safeUi.panel !== "withdraw";
  $("safe-slip").hidden = safeUi.panel !== "swap";
  $("safe-book").hidden = !trading;
  $("safe-orders-wrap").hidden = safeUi.panel !== "limit";
  $("safe-confirm").hidden = !safeUi.confirm;
  const labels = { swap: "Review swap", limit: "Review limit", deposit: "Review deposit", withdraw: "Review withdraw" };
  $("safe-order").textContent = labels[safeUi.panel] || "Review";
  $("safe-hint").textContent = safeUi.panel === "limit"
    ? "A limit rests at the price you type until it fills or you cancel it."
    : safeUi.panel === "swap"
      ? "The swap stays on SafeTrade until you withdraw."
      : safeUi.panel === "deposit"
        ? "Deposit sends from this wallet. WART uses Warthog mainnet."
        : "Withdraw pays back to this wallet. SafeTrade asks for an email code and 2FA the first time.";
  paintSafeQuote();
}

function safeKeyHint(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  if (trimmed.length <= 4) return "saved";
  return `····${trimmed.slice(-4)}`;
}

function safeBalanceLine(asset) {
  const row = safeRows.find((item) => item.asset === asset);
  if (!row) return "0 free";
  const free = trimAmount(row.available);
  if (row.locked > 0) return `${free} free · ${trimAmount(row.locked)} locked`;
  return `${free} free`;
}

function paintSafeKeyStatus() {
  const status = $("safe-key-status");
  if (!status) return;
  status.textContent = safeCreds
    ? `Key in this session ${safeKeyHint(safeCreds.apiKey)}`
    : "No SafeTrade key in this session yet.";
}

function paintSafeCheckButton() {
  const button = $("safe-check");
  if (!button) return;
  const typed = Boolean($("safe-key").value.trim() || $("safe-secret").value.trim());
  button.textContent = safeChecking ? "Checking…" : typed ? "Save and check balances" : "Check balances";
  button.disabled = safeChecking;
  $("safe-key").disabled = safeChecking;
  $("safe-secret").disabled = safeChecking;
  const clear = $("safe-clear");
  if (clear) clear.disabled = safeChecking;
}

function paintSafeBalances() {
  const host = $("safe-balances");
  if (!host) return;
  host.replaceChildren();
  if (!safeChecked) return;
  const card = document.createElement("div");
  card.className = "safe-accepted";
  const title = document.createElement("p");
  title.className = "safe-accepted-title";
  title.textContent = "SafeTrade accepted this address";
  card.append(title);
  for (const asset of ["WART", "USDT"]) {
    const label = document.createElement("p");
    label.className = "safe-accepted-k";
    label.textContent = asset;
    const line = document.createElement("p");
    line.className = "safe-accepted-line";
    line.textContent = safeBalanceLine(asset);
    card.append(label, line);
  }
  for (const row of safeRows) {
    if (row.asset === "WART" || row.asset === "USDT") continue;
    if (!(row.available > 0) && !(row.locked > 0)) continue;
    const extra = document.createElement("p");
    extra.className = "swap-fine";
    extra.textContent = `${row.asset} ${safeBalanceLine(row.asset)}`;
    card.append(extra);
  }
  host.append(card);
}

async function checkSafeBalances() {
  const gen = ++safeCheckGen;
  safeChecking = true;
  $("safe-check-error").textContent = "";
  $("safe-error").textContent = "";
  paintSafeCheckButton();
  try {
    const typedKey = $("safe-key").value.trim();
    const typedSecret = $("safe-secret").value.trim();
    if (typedKey || typedSecret) {
      if (!typedKey || !typedSecret) {
        throw new Error("Enter both the API key and the secret, then check again.");
      }
      safeCreds = { apiKey: typedKey, secret: typedSecret };
      $("safe-key").value = "";
      $("safe-secret").value = "";
    }
    if (!safeCreds) throw new Error("Save a SafeTrade API key and secret first.");
    safeChecked = false;
    safeRows = [];
    paintSafeKeyStatus();
    paintSafeBalances();
    paintSafeQuote();
    const balances = await safeBalances(safeCreds);
    if (gen !== safeCheckGen) return;
    safeRows = balances;
    safeChecked = true;
    paintSafeBalances();
    paintSafeQuote();
    if (safeUi.panel === "limit") await paintSafeOrders();
  } catch (error) {
    if (gen !== safeCheckGen) return;
    safeChecked = false;
    safeRows = [];
    paintSafeBalances();
    paintSafeQuote();
    $("safe-check-error").textContent = safeErrorText(error);
  } finally {
    if (gen === safeCheckGen) {
      safeChecking = false;
      paintSafeCheckButton();
    }
  }
}

function paintSafeOrdersEmpty() {
  $("safe-orders").replaceChildren();
  $("safe-orders-empty").hidden = false;
}

async function paintSafeOrders() {
  const list = $("safe-orders");
  list.replaceChildren();
  const pair = currentSafePair();
  if (!safeCreds || !pair) {
    $("safe-orders-empty").hidden = false;
    return;
  }
  const rows = await safeOpenOrders(safeCreds, pair.market.id);
  $("safe-orders-empty").hidden = rows.length > 0;
  for (const row of rows) {
    const li = document.createElement("li");
    const dir = document.createElement("div");
    dir.textContent = `${row.side} ${row.amount} @ ${row.price}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tiny";
    button.textContent = "Cancel";
    button.dataset.safeCancel = row.id;
    li.append(dir, button);
    list.append(li);
  }
}

function paintSafeBook() {
  const host = $("safe-book");
  host.replaceChildren();
  const pair = currentSafePair();
  if (!pair) return;
  if (!safeUi.depth) {
    const note = document.createElement("p");
    note.className = "swap-fine";
    note.textContent = "Reading the book…";
    host.append(note);
    return;
  }
  const add = (level, kind, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = kind === "ask" ? "is-ask" : "is-bid";
    if (safeUi.panel === "swap" && currentSafePair()?.side === (kind === "ask" ? "buy" : "sell") && index < 8) {
      const value = Number($("safe-amount").value);
      const fill = value > 0 ? walkBook(safeUi.depth, currentSafePair().side, value, safeUi.last) : null;
      if (fill && index < fill.touched) button.classList.add("is-touch");
    }
    button.dataset.bookPrice = String(level.price);
    button.textContent = `${level.price} · ${level.amount}`;
    host.append(button);
  };
  safeUi.depth.asks.slice(0, 8).slice().reverse().forEach((level, index, rows) => add(level, "ask", rows.length - 1 - index));
  safeUi.depth.bids.slice(0, 8).forEach((level, index) => add(level, "bid", index));
}

async function refreshSafeBook() {
  const pair = currentSafePair();
  if (!pair || (safeUi.panel !== "swap" && safeUi.panel !== "limit")) {
    safeUi.depth = null;
    paintSafeBook();
    return;
  }
  try {
    safeUi.depth = await safeDepth(pair.market.id);
    paintSafeBook();
    paintSafeQuote();
  } catch (error) {
    safeUi.depth = null;
    $("safe-book").textContent = safeErrorText(error);
  }
}

async function nodeOn(base, path, body) {
  if (body == null) {
    const response = await fetch(`/api/node?base=${encodeURIComponent(base)}&path=${encodeURIComponent(path)}`);
    const json = await response.json();
    if (!response.ok || json.code !== 0) throw new Error(json.error || "The Warthog node did not answer");
    return json.data;
  }
  const response = await fetch("/api/node", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ base, path, body }),
  });
  const json = await response.json();
  if (!response.ok || json.code !== 0) throw new Error(json.error || "The node rejected the transaction");
  return json.data;
}

async function loadSafeWallet() {
  const pay = currentSafePay();
  safeUi.walletFree = null;
  if (safeUi.panel !== "deposit" || !pay || !session) {
    paintSafeQuote();
    return;
  }
  try {
    if (pay.chain === "wart") {
      const base = NETWORKS.mainnet.base;
      const data = await nodeOn(base, `account/${session.address}/wart_balance`).catch(() => nodeOn(base, `account/${session.address}/balance`));
      const live = breakdownOf(data);
      safeUi.walletFree = { text: formatE8(live.available), raw: live.available, locked: live.locked + live.mempool };
    } else if (pay.chain === "bitcoin") {
      if (!session.btcAddress) safeUi.walletFree = { missing: "Bitcoin needs a recovery phrase." };
      else {
        const read = await readNativeBalance("bitcoin", session.btcAddress);
        safeUi.walletFree = { text: formatUnits(read.amount, 8), raw: read.amount };
      }
    } else if (pay.chain === "solana") {
      if (!session.solAddress) safeUi.walletFree = { missing: "Solana needs a recovery phrase." };
      else if (pay.currency !== "sol") safeUi.walletFree = { missing: "This preview cannot sign an SPL token transfer. Native SOL can be deposited." };
      else {
        const read = await readNativeBalance("solana", session.solAddress);
        safeUi.walletFree = { text: formatUnits(read.amount, 9), raw: read.amount };
      }
    } else if (!session.evmAddress) {
      safeUi.walletFree = { missing: "Ethereum needs a recovery phrase." };
    } else if (pay.currency === "eth") {
      const read = await readNativeBalance("ethereum", session.evmAddress);
      safeUi.walletFree = { text: formatUnits(read.amount, 18), raw: read.amount };
    } else {
      const token = (HOLDINGS.ethereum || []).find((row) => row.symbol === pay.symbol);
      if (!token?.address) safeUi.walletFree = { missing: `This wallet cannot send ${pay.symbol} on Ethereum yet.` };
      else {
        const raw = await erc20Balance("ethereum", token.address, session.evmAddress);
        safeUi.walletFree = { text: formatUnits(raw, token.decimals), raw };
      }
    }
  } catch (error) {
    safeUi.walletFree = { missing: error.message };
  }
  paintSafeQuote();
}

async function paintSafePage() {
  const gen = ++safePaintGen;
  $("safe-error").textContent = "";
  paintSafeChrome();
  paintSafeKeyStatus();
  paintSafeCheckButton();
  if (!safeChecking) paintSafeBalances();
  const pair = currentSafePair();
  const pay = currentSafePay();
  try {
    if (pair) {
      const ticker = await safeTicker(pair.market.id);
      if (gen !== safePaintGen) return;
      safeUi.last = Number(ticker.last) || 0;
      $("safe-ticker").textContent = `${ticker.market} last ${ticker.last}${ticker.change ? ` (${ticker.change}%)` : ""}`;
    } else if (pay) {
      safeUi.last = 0;
      $("safe-ticker").textContent = `${pay.symbol} · ${safeUi.network}`;
    }
  } catch (error) {
    if (gen === safePaintGen) $("safe-ticker").textContent = safeErrorText(error);
  }
  if (gen !== safePaintGen) return;
  if (safeUi.panel === "swap" || safeUi.panel === "limit") void refreshSafeBook();
  else {
    safeUi.depth = null;
    paintSafeBook();
  }
  if (!safeCreds) {
    safeRows = [];
    safeChecked = false;
    if (!safeChecking) {
      paintSafeBalances();
      paintSafeOrdersEmpty();
    }
  } else if (safeChecked && !safeChecking) {
    try {
      const rows = await safeBalances(safeCreds);
      if (gen !== safePaintGen || safeChecking) return;
      safeRows = rows;
      paintSafeBalances();
      if (safeUi.panel === "limit") await paintSafeOrders();
      else paintSafeOrdersEmpty();
    } catch {
      if (gen !== safePaintGen || safeChecking) return;
      if (safeUi.panel === "limit") {
        try { await paintSafeOrders(); } catch { paintSafeOrdersEmpty(); }
      }
    }
  } else if (!safeChecking) {
    paintSafeOrdersEmpty();
  }
  if (gen !== safePaintGen) return;
  if (safeUi.panel === "deposit") void loadSafeWallet();
  paintSafeQuote();
}

function flipSafeLegs() {
  if (safeUi.panel === "deposit") safeUi.panel = "withdraw";
  else if (safeUi.panel === "withdraw") safeUi.panel = "deposit";
  else {
    const pay = currentSafePay();
    const receive = currentSafeReceive();
    if (pay && receive) {
      safeUi.payId = receive.id;
      safeUi.receiveId = pay.id;
      safeUi.network = receive.network;
    }
  }
  safeUi.confirm = false;
  paintSafeChrome();
  void paintSafePage();
}

async function fillSafeMax() {
  $("safe-error").textContent = "";
  const pay = currentSafePay();
  if (!pay) return;
  if (safeUi.panel !== "deposit" && !safeChecked) {
    $("safe-error").textContent = "Check balances first.";
    return;
  }
  if (safeUi.panel === "deposit") {
    if (!safeUi.walletFree || safeUi.walletFree.missing) {
      $("safe-error").textContent = safeUi.walletFree?.missing || "Checking the wallet balance.";
      return;
    }
    let text = safeUi.walletFree.text;
    try {
      if (pay.currency === "eth" && session?.evmAddress) {
        const reserve = await evmTransferReserve("ethereum");
        const room = safeUi.walletFree.raw > reserve ? safeUi.walletFree.raw - reserve : 0n;
        text = formatUnits(room, 18);
      } else if (pay.currency === "sol" && session?.solAddress) {
        text = formatUnits(await maxSendableSol(session.solAddress), 9);
      } else if (pay.chain === "bitcoin" && session?.btcAddress) {
        const [utxos, rate] = await Promise.all([fetchBtcUtxos(session.btcAddress), fetchBtcFeeRate()]);
        text = formatUnits(maxSendableBtc(utxos.filter((row) => row.confirmed !== false), rate), 8);
      }
    } catch (error) {
      $("safe-error").textContent = error.message;
      return;
    }
    $("safe-amount").value = text;
    paintSafeQuote();
    return;
  }
  const row = safeBalance(pay.symbol);
  $("safe-amount").value = trimAmount(row.available);
  if (row.locked > 0 && !(row.available > 0)) {
    $("safe-error").textContent = `Only ${trimAmount(row.available)} ${pay.symbol} free; ${trimAmount(row.locked)} locked in open orders.`;
  }
  paintSafeQuote();
}

function safeProblem() {
  const pay = currentSafePay();
  const value = Number($("safe-amount").value);
  if (!safeChecked) return "Check balances first.";
  if (!pay || !(value > 0)) return "Enter an amount.";
  const trading = safeUi.panel === "swap" || safeUi.panel === "limit";
  if (trading) {
    const pair = currentSafePair();
    const receive = currentSafeReceive();
    if (!pair) return `SafeTrade has no ${pay.symbol}/${receive?.symbol || "—"} market.`;
    if (safeUi.panel === "limit") {
      const price = Number($("safe-price").value);
      if (!(price > 0)) return "Enter a limit price.";
      const baseSize = pair.side === "sell" ? value : value / price;
      if (!(baseSize > 0) || baseSize < pair.market.minBase) return `Minimum ${pair.side} is ${pair.market.minBase} ${pair.market.base}.`;
    } else if (pair.side === "sell" && value < pair.market.minBase) {
      return `Minimum ${pair.market.base} sell is ${pair.market.minBase}.`;
    }
    const spot = safeBalance(pay.symbol);
    if (value > spot.available + 1e-12) {
      $("safe-amount").value = trimAmount(spot.available);
      return `Only ${trimAmount(spot.available)} ${pay.symbol} free; ${trimAmount(spot.locked)} locked in open orders.`;
    }
    return "";
  }
  if (safeUi.panel === "deposit") {
    if (pay.chain === "solana" && pay.currency !== "sol") return "This preview cannot sign an SPL token transfer. Native SOL can be deposited.";
    if (value + 1e-12 < pay.minDeposit) return `Minimum ${pay.symbol} deposit is ${pay.minDeposit}.`;
    if (safeUi.walletFree?.missing) return safeUi.walletFree.missing;
    if (safeUi.walletFree && Number(safeUi.walletFree.text) + 1e-9 < value) {
      $("safe-amount").value = safeUi.walletFree.text;
      return `Only ${safeUi.walletFree.text} ${pay.symbol} is in this wallet.`;
    }
    return "";
  }
  if (!safeWithdrawAddress(pay)) return `This wallet has no ${pay.symbol} address to withdraw to.`;
  if (value + 1e-12 < pay.minWithdraw) return `Minimum ${pay.symbol} withdraw is ${pay.minWithdraw}.`;
  const spot = safeBalance(pay.symbol);
  if (value > spot.available + 1e-12) {
    $("safe-amount").value = trimAmount(spot.available);
    return `Only ${trimAmount(spot.available)} ${pay.symbol} free; ${trimAmount(spot.locked)} locked in open orders.`;
  }
  return "";
}

function safeWithdrawAddress(route) {
  if (!session || !route) return "";
  if (route.chain === "wart") return session.address || "";
  if (route.chain === "ethereum") return session.evmAddress || "";
  if (route.chain === "bitcoin") return session.btcAddress || "";
  if (route.chain === "solana") return session.solAddress || "";
  return "";
}

function reviewSafeTrade() {
  $("safe-error").textContent = "";
  const problem = safeProblem();
  if (problem) {
    $("safe-error").textContent = problem;
    safeUi.confirm = false;
    $("safe-confirm").hidden = true;
    return;
  }
  const pay = currentSafePay();
  const receive = currentSafeReceive();
  const amount = $("safe-amount").value.trim();
  safeUi.confirm = true;
  $("safe-confirm").hidden = false;
  const action = safeUi.panel;
  const receiveText = $("safe-receive-amount").textContent;
  $("safe-confirm-copy").textContent = action === "deposit"
    ? `Send ${amount} ${pay.symbol} from this wallet to the SafeTrade deposit address.`
    : action === "withdraw"
      ? `Withdraw about ${receiveText} ${pay.symbol} to this wallet after the fee.`
      : `Pay ${amount} ${pay.symbol} for about ${receiveText} ${receive?.symbol || ""}.`;
  $("safe-confirm-go").textContent = action === "deposit" ? "Confirm deposit" : action === "withdraw" ? "Confirm withdraw" : action === "limit" ? "Confirm limit" : "Confirm swap";
}

function erc20TransferData(to, amount) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(to)) throw new Error("SafeTrade returned a deposit address this wallet cannot send to.");
  const addr = to.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  return `0xa9059cbb${addr}${amount.toString(16).padStart(64, "0")}`;
}

async function sendSafeWart(to, amountText) {
  const dest = to.trim().replace(/^0x/i, "").toLowerCase();
  if (!validateAddress(dest)) throw new Error("SafeTrade returned a deposit address this wallet cannot send to.");
  const amount = parseWartToE8(amountText);
  if (amount == null || amount <= 0n) throw new Error("Enter an amount greater than 0, with at most 8 decimals.");
  const base = NETWORKS.mainnet.base;
  const feeData = await nodeOn(base, "tools/encode16bit/from_string/0.001");
  const fee = BigInt(feeData.roundedE8 ?? feeData.rounded?.E8);
  const liveData = await nodeOn(base, `account/${session.address}/wart_balance`).catch(() => nodeOn(base, `account/${session.address}/balance`));
  const live = breakdownOf(liveData);
  if (amount + fee > live.available) {
    const room = live.available > fee ? live.available - fee : 0n;
    $("safe-amount").value = formatE8(room);
    throw new Error(`Only ${formatE8(live.available)} free; ${formatE8(live.locked + live.mempool)} locked in open orders.`);
  }
  const head = await nodeOn(base, "chain/head");
  const chain = head.chainHead || head;
  if (!chain.pinHash || chain.pinHeight == null) throw new Error("Chain head is missing a pin");
  const tx = await signHeld("transfer", {
    pinHash: chain.pinHash,
    pinHeight: chain.pinHeight,
    nonceId: crypto.getRandomValues(new Uint32Array(1))[0],
    feeE8: fee,
    toAddr: dest,
    amountE8: amount,
    network: "mainnet",
  });
  const result = await nodeOn(base, "transaction/add", tx);
  return result?.txHash || result?.hash || "submitted";
}

async function sendSafeDeposit(route, amountText, dest) {
  if (route.chain === "wart") return sendSafeWart(dest, amountText);
  if (route.chain === "bitcoin") {
    if (!session.btcAddress) throw new Error("Bitcoin needs a recovery phrase.");
    const to = assertBtcAddress(dest);
    const amount = parseUnits(amountText, 8);
    if (amount == null || amount <= 0n) throw new Error("Enter an amount.");
    const [utxos, rate] = await Promise.all([fetchBtcUtxos(session.btcAddress), fetchBtcFeeRate()]);
    const max = maxSendableBtc(utxos.filter((row) => row.confirmed !== false), rate);
    if (amount > max) throw new Error(`Only ${formatUnits(max, 8)} BTC can be sent after the network fee.`);
    return vaultCall("sendBtc", { to, amount });
  }
  if (route.chain === "solana") {
    if (route.currency !== "sol") throw new Error("This preview cannot sign an SPL token transfer. Native SOL can be deposited.");
    if (!session.hasPhrase || !session.solAddress) throw new Error("Solana needs a recovery phrase.");
    assertSolAddress(dest);
    const amount = parseUnits(amountText, 9);
    if (amount == null || amount <= 0n) throw new Error("Enter an amount.");
    const max = await maxSendableSol(session.solAddress);
    if (amount > max) throw new Error(`Only ${formatUnits(max, 9)} SOL can be sent after the network fee and the rent reserve.`);
    return vaultCall("sendSol", { to: dest.trim(), amount });
  }
  if (!session.evmAddress) throw new Error("Ethereum needs a recovery phrase.");
  if (route.currency === "eth") {
    if (!/^0x[0-9a-fA-F]{40}$/.test(dest)) throw new Error("SafeTrade returned a deposit address this wallet cannot send to.");
    const amount = parseUnits(amountText, 18);
    if (amount == null || amount <= 0n) throw new Error("Enter an amount.");
    const live = await readNativeBalance("ethereum", session.evmAddress);
    const reserve = await evmTransferReserve("ethereum");
    if (amount + reserve > live.amount) throw new Error(`Only ${formatNative(live.amount, 18)} ETH available, and the network fee is extra.`);
    return vaultCall("sendNativeEvm", { to: dest, amount, chain: "ethereum" });
  }
  const token = (HOLDINGS.ethereum || []).find((row) => row.symbol === route.symbol);
  if (!token?.address) throw new Error(`This wallet cannot send ${route.symbol} on Ethereum yet.`);
  const amount = parseUnits(amountText, token.decimals);
  if (amount == null || amount <= 0n) throw new Error("Enter an amount.");
  const raw = await erc20Balance("ethereum", token.address, session.evmAddress);
  if (amount > raw) throw new Error(`Only ${formatUnits(raw, token.decimals)} ${route.symbol} free.`);
  return vaultCall("sendEvmCall", { to: token.address, data: erc20TransferData(dest, amount), value: 0n, chain: "ethereum" });
}

async function submitSafeTrade() {
  const button = $("safe-confirm-go");
  button.disabled = true;
  $("safe-error").textContent = "";
  try {
    if (!safeCreds || !safeChecked) throw new Error("Check balances first.");
    const pay = currentSafePay();
    const receive = currentSafeReceive();
    const value = Number($("safe-amount").value);
    if (safeUi.panel === "swap" || safeUi.panel === "limit") {
      safeRows = await safeBalances(safeCreds);
      paintSafeBalances();
      const problem = safeProblem();
      if (problem) throw new Error(problem);
      const pair = currentSafePair();
      if (safeUi.panel === "limit") {
        const price = Number($("safe-price").value);
        const base = pair.side === "sell" ? value : value / price;
        const order = await safeLimitOrder(safeCreds, { market: pair.market, side: pair.side, amount: base, price });
        $("safe-hint").textContent = `Limit ${pair.side} resting at ${order.price || price} ${pair.market.quote}.`;
      } else {
        const order = await safeSwap(safeCreds, { market: pair.market, side: pair.side, amount: value, slippageBps: safeUi.slippage });
        $("safe-hint").textContent = order.filled > 0
          ? `Filled ${order.filled} ${pair.market.base}.`
          : `Order ${order.id || "sent"} is ${order.state || "placed"}.`;
      }
      $("safe-amount").value = "";
    } else if (safeUi.panel === "deposit") {
      const limits = await safePublicNetwork(pay.currency, pay.blockchainKey);
      if (limits && !limits.depositEnabled) throw new Error("SafeTrade has deposits turned off for this coin.");
      if (limits && value + 1e-12 < limits.minDeposit) throw new Error(`Minimum ${pay.symbol} deposit is ${limits.minDeposit}.`);
      const dest = await safeDepositAddress(safeCreds, pay.currency, pay.blockchainKey);
      const sent = await sendSafeDeposit(pay, $("safe-amount").value.trim(), dest);
      $("safe-hint").textContent = `${$("safe-amount").value.trim()} ${pay.symbol} sent to SafeTrade. ${sent}`;
      $("safe-amount").value = "";
    } else {
      const result = await safeWithdrawCoin(safeCreds, {
        currency: pay.currency,
        blockchainKey: pay.blockchainKey,
        min: pay.minWithdraw,
        fee: pay.fee,
        decimals: pay.decimals,
        bookLabel: pay.symbol,
      }, {
        amount: value,
        address: safeWithdrawAddress(pay),
        emailCode: $("safe-email").value,
        otpCode: $("safe-otp").value,
      });
      if (result?.needCode) {
        if (result.clearEmail) $("safe-email").value = "";
        throw new Error(result.message);
      }
      $("safe-email").value = "";
      $("safe-otp").value = "";
      $("safe-hint").textContent = `Withdraw ${result.amount || value} ${pay.symbol} submitted.`;
      $("safe-amount").value = "";
    }
    safeUi.confirm = false;
    $("safe-confirm").hidden = true;
    await paintSafePage();
  } catch (error) {
    $("safe-error").textContent = safeErrorText(error);
  } finally {
    button.disabled = false;
  }
}

async function importWalletFile(event) {
  event.preventDefault();
  setSetupError("");
  const password = $("file-pass").value;
  const file = $("wallet-file").files && $("wallet-file").files[0];
  if (!file) {
    setSetupError("Choose a warthog_wallet.txt file.");
    return;
  }
  if (!password) {
    setSetupError("Enter the file password.");
    return;
  }
  if (savedRecord() && !window.confirm("Replace the wallet saved in this window with this file?")) return;
  let wallet = null;
  try {
    wallet = await decryptWalletFile(await file.text(), password);
    const account = wallet.mnemonic
      ? chainAccountsFromPhrase(wallet.mnemonic)
      : chainAccountsFromPrivateKey(wallet.privateKey);
    if (wallet.address && account.address.toLowerCase() !== String(wallet.address).toLowerCase()) {
      throw new Error("That file did not match its address.");
    }
    await saveAccount(account, password);
    $("file-pass").value = "";
    $("wallet-file").value = "";
  } catch (error) {
    setSetupError(error.message);
  } finally {
    if (wallet) {
      wallet.privateKey = "";
      wallet.mnemonic = "";
    }
  }
}

let brandReady = false;

function motionReduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Chromium: VP9/WebM with a transparent background so the CSS surface color
// shows through (the mp4's full-range #0b0b0d / #0e0f11 is crushed to black).
// WebKit keeps the flattened mp4. window.__hogChromium is set only by the
// Electron chrome preload, so regular Hog is unchanged.
function brandClip(stem, bust) {
  const file = `${stem}.${window.__hogChromium ? "webm" : "mp4"}`;
  return bust != null ? `${file}?play=${bust}` : file;
}

function stopCelebrate() {
  const el = $("wallet-run");
  if (!el) return;
  el.pause();
  el.hidden = true;
  if (el.getAttribute("src")) {
    el.removeAttribute("src");
    try { el.load(); } catch { /* element is already clear */ }
  }
}

function celebrateWallet() {
  const el = $("wallet-run");
  if (!el || !brandReady || document.hidden || motionReduced()) return;
  if (wallet.classList.contains("is-hidden")) return;
  const play = Number(el.dataset.play || "0") + 1;
  el.dataset.play = String(play);
  el.hidden = false;
  el.removeAttribute("src");
  try { el.load(); } catch { /* element is already clear */ }
  // A seek back to 0 freezes this clip in WebKitGTK. A new URL starts a fresh play.
  el.src = brandClip("wartlogorun-wallet", play);
  const pending = el.play();
  if (pending && pending.catch) pending.catch(() => stopCelebrate());
}

function armCelebrate() {
  const el = $("wallet-run");
  if (!el || el.dataset.armed) return;
  el.dataset.armed = "1";
  el.addEventListener("ended", () => stopCelebrate());
  el.addEventListener("error", () => stopCelebrate());
}

let bootOpened = false;

function resumeAfterFlash() {
  if (bootOpened) return;
  bootOpened = true;
  const last = sessionStorage.getItem(LAST_URL);
  if (last) openUrl(last);
}

function bootFlash() {
  const flash = $("boot-flash");
  const video = $("boot-video");
  if (video && window.__hogChromium && !/\.webm(\?|$)/.test(video.getAttribute("src") || "")) {
    video.src = brandClip("wartlogorun");
  }
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    document.removeEventListener("keydown", onKey);
    brandReady = true;
    if (video) {
      video.pause();
      video.removeAttribute("src");
      try { video.load(); } catch { /* splash element already gone */ }
    }
    if (!flash) {
      resumeAfterFlash();
      return;
    }
    flash.classList.add("is-done");
    flash.setAttribute("aria-hidden", "true");
    setTimeout(() => { flash.hidden = true; }, 280);
    resumeAfterFlash();
  };
  const onKey = (event) => {
    if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      finish();
    }
  };
  document.addEventListener("visibilitychange", () => {
    const clip = $("wallet-run");
    if (clip && !clip.hidden) {
      if (document.hidden) clip.pause();
      else if (!clip.ended) {
        const pending = clip.play();
        if (pending && pending.catch) pending.catch(() => {});
      }
    }
    if (done || !video) return;
    if (document.hidden) {
      video.pause();
      return;
    }
    const pending = video.play();
    if (pending && pending.catch) pending.catch(() => {});
  });
  if (!flash || !video || motion) {
    if (flash) flash.hidden = true;
    finish();
    return;
  }
  video.addEventListener("ended", finish);
  video.addEventListener("error", finish);
  flash.addEventListener("click", finish);
  document.addEventListener("keydown", onKey);
  setTimeout(finish, 8000);
  try { flash.focus({ preventScroll: true }); } catch { flash.focus(); }
  const pending = video.play();
  if (pending && pending.catch) pending.catch(() => {});
}

const savedChain = localStorage.getItem(CHAIN_KEY);
if (savedChain && CHAIN_VIEW[savedChain]) networkSelect.value = savedChain;
bind();
paintNetMenu();
renderBookmarks();
applyHomeIntro();
paintHomeActivity();
createTab();
showSetup();
setWalletOpen(localStorage.getItem(WALLET_OPEN_KEY) !== "0");
setTabsOpen(localStorage.getItem(TABS_OPEN_KEY) !== "0");
restoreSpotTops();
armCelebrate();
bootFlash();
window.__hogReady = true;


// ---------- Solo mining (BzMiner -> stratum 127.0.0.1:3456 -> node tab, mainnet or DeFi testnet) ----------
const MINING_ADDRESS_RE = /^[0-9a-fA-F]{48}$/;
let miningAddressDirty = false;
let miningLauncherHold = 0;

function setText(id, text) {
  const el = $(id);
  if (el) el.textContent = text;
}

function formatMiningHashrate(hps) {
  if (hps == null || !Number.isFinite(Number(hps))) return "—";
  const n = Number(hps);
  const steps = [[1e12, "TH/s"], [1e9, "GH/s"], [1e6, "MH/s"], [1e3, "kH/s"]];
  for (const [div, unit] of steps) {
    if (n >= div) {
      const v = n / div;
      return `${v >= 1000 ? String(Math.round(v)) : v.toFixed(1)} ${unit}`;
    }
  }
  return `${n >= 100 ? Math.round(n) : n.toFixed(1)} H/s`;
}

function paintMining(state) {
  const button = $("mining-toggle");
  const status = $("mining-status");
  const error = $("mining-error");
  if (!button || !status || !error || !state) return;
  delete button.dataset.busy;
  button.disabled = false;
  const on = Boolean(state.enabled);
  button.classList.toggle("is-on", on);
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.textContent = on ? "Turn off" : "Turn on";
  if (state.command) setText("mining-command", state.command);
  const sources = [];
  if (state.mainnetNodeSource) sources.push(`Mainnet node build: ${state.mainnetNodeSource}.`);
  if (state.defiNodeSource) sources.push(`DeFi node build: ${state.defiNodeSource}.`);
  setText("mining-source", sources.join(" "));
  const setting = state.networkSetting || "auto";
  for (const radio of document.querySelectorAll('input[name="mining-network"]')) {
    if (document.activeElement !== radio) radio.checked = radio.value === setting;
  }
  const label = state.miningNetworkLabel || "";
  setText("mining-network-eyebrow", label ? `Network: ${label}` : "Network: follows the node tab");
  setText("mining-stat-network", label || "—");
  const tabNet = state.pageNetwork === "official1" ? "Mainnet" : state.pageNetwork === "defi" ? "DeFi testnet" : "";
  setText("mining-network-note", setting === "auto"
    ? (label ? `Following the node tab: ${label}.` : "Start the node tab and Hog mines on its network.")
    : tabNet && tabNet !== label
      ? `The node tab is running ${tabNet}. Switch it to ${label}, or pick Follow node tab.`
      : `Pinned to ${label}.`);
  const card = $("mining-card");
  if (card) card.dataset.network = state.miningNetwork || "";
  const input = $("mining-address");
  if (input && !miningAddressDirty && document.activeElement !== input) input.value = state.address || "";
  if (!miningAddressDirty) {
    setText("mining-address-note", state.address ? "Saved. BzMiner's command below uses it." : "Paste the address you want block rewards paid to.");
  }
  const tab = !state.pageConnected
    ? "Not open"
    : !state.pageNetwork
      ? "Open, not started"
      : state.miningNetwork && tabNet !== label
        ? `On ${tabNet || state.pageNetwork}`
        : state.synced ? "Synced" : miningSyncText(state);
  setText("mining-stat-node", tab);
  setText("mining-stat-height", state.height ? Number(state.height).toLocaleString() : "—");
  setText("mining-stat-miners", String(state.miners || 0));
  setText("mining-stat-hashrate", formatMiningHashrate(state.bzminer && state.bzminer.ok ? state.bzminer.hashrate : null));
  setText("mining-stat-shares", String(state.shares || 0));
  setText("mining-stat-jobs", String(state.jobs || 0));
  // Blocks the node tab was slow to confirm are "checking" until the chain settles them.
  setText("mining-stat-blocks", `${state.blocks || 0}${state.pending ? ` (+${state.pending} checking)` : ""}`);
  setText("mining-stat-rejected", `${state.rejected || 0}${state.stale ? ` (${state.stale} stale)` : ""}`);
  setText("mining-last", state.lastResult || "");
  if (!on) {
    status.textContent = "Off. Turn this on to let BzMiner connect.";
    setStatusPill("mining-pill", "Off", "muted");
  } else if (!state.stratumListening) {
    status.textContent = "On, but the stratum port could not open.";
    setStatusPill("mining-pill", "Problem", "bad");
  } else {
    setStatusPill("mining-pill", state.miners ? "Mining" : "On", "ok");
    const miners = state.miners ? `${state.miners} miner${state.miners === 1 ? "" : "s"} connected.` : "Waiting for BzMiner.";
    const tailnetOn = Array.isArray(state.tailnetListening) && state.tailnetListening[0] ? ` and ${state.tailnetListening[0]}:${state.stratumPort} (tailnet)` : "";
    status.textContent = `Stratum on 127.0.0.1:${state.stratumPort}${tailnetOn}${label ? ` for ${label}` : ""}. ${miners}`;
  }
  error.textContent = state.error || state.lastError || "";
  paintMiningTailnet(state);
  paintMiningLaunchers(state);
}

function paintMiningLaunchers(state) {
  const list = $("mining-launchers");
  if (!list || !state) return;
  const pinned = Boolean(state.launcherPinned);
  const items = Array.isArray(state.launchers) ? state.launchers : [];
  list.replaceChildren(...items.map((item) => {
    const row = document.createElement("div");
    row.className = `mining-launcher${item.active ? " is-on" : ""}`;
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "mining-launcher";
    radio.value = item.id;
    radio.checked = Boolean(item.active);
    radio.disabled = item.id === "pinned" || Boolean(item.problem);
    radio.setAttribute("aria-label", item.name || "Start file");
    if (!radio.disabled) radio.addEventListener("change", () => chooseMiningLauncher(item.id));
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = item.name || "Start file";
    row.append(radio, name);
    if (item.id !== "default" && item.id !== "pinned") {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "tiny";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => removeMiningLauncher(item.id));
      row.append(remove);
    }
    const path = document.createElement("p");
    path.className = "path";
    path.textContent = item.path || "";
    row.append(path);
    if (item.problem) {
      const problem = document.createElement("p");
      problem.className = "path is-problem";
      problem.textContent = item.problem;
      row.append(problem);
    }
    return row;
  }));
  if (Date.now() < miningLauncherHold) return;
  const fallback = pinned
    ? ""
    : "Pick one. The next start uses it. Stop the miner first when it is already running.";
  setText("mining-launcher-note", state.launcherNote || fallback);
}

/** "Syncing (height X of ~Y)" while the mining ready gate is closed. */
function miningSyncText(state) {
  const fmt = (n) => Number(n).toLocaleString();
  if (state.nodeHeight && state.tipHeight) return `Syncing (height ${fmt(state.nodeHeight)} of ~${fmt(state.tipHeight)})`;
  if (state.nodeHeight) return state.gate === "no-tip" ? `Syncing (height ${fmt(state.nodeHeight)}, checking the network tip)` : `Syncing (height ${fmt(state.nodeHeight)})`;
  return "Syncing";
}

function paintMiningTailnet(state) {
  const allow = $("mining-tailnet-allow");
  if (allow && document.activeElement !== allow) allow.checked = Boolean(state.allowTailnet);
  const listening = Array.isArray(state.tailnetListening) ? state.tailnetListening : [];
  let note;
  if (!state.allowTailnet) {
    note = "Off: only BzMiner on this computer can connect. On: other computers on your Tailscale network can mine to this node too. Hog listens on its Tailscale address only, never on your LAN or the internet, and refuses anyone outside the tailnet.";
  } else if (!state.tailnetAvailable) {
    note = "On, but this computer has no Tailscale address. Start Tailscale on the Tailscale page.";
  } else if (!state.stratumListening) {
    note = `On. Rigs can connect to ${state.tailnetDnsName || state.tailnetAddress} once you turn the mining port on.`;
  } else if (state.tailnetError) {
    note = state.tailnetError;
  } else {
    note = `On: listening on ${listening.join(" and ")} port ${state.stratumPort} for rigs on your tailnet.${state.refused ? ` Refused ${state.refused} connection${state.refused === 1 ? "" : "s"} from outside the tailnet.` : ""}`;
  }
  setText("mining-tailnet-note", note);
  const remote = $("mining-tailnet-remote");
  if (remote) remote.hidden = !(state.allowTailnet && state.remoteCommand);
  setText("mining-remote-command", state.remoteCommand || "");
  setText("mining-remote-command-windows", state.remoteCommandWindows || "");
  setText("mining-remote-ip", state.remoteCommandIp ? `If the rig does not use MagicDNS, use the IP: ${state.remoteCommandIp}` : "");
  const table = $("mining-workers");
  if (!table) return;
  const rows = Array.isArray(state.workers) ? state.workers : [];
  table.hidden = !rows.length;
  const body = table.querySelector("tbody");
  body.replaceChildren(...rows.map((w) => {
    const tr = document.createElement("tr");
    for (const value of [w.worker || "(no -r name)", w.remote ? w.source : "this computer", w.connected ? "yes" : "no", w.shares, `${w.blocks}${w.pending ? ` (+${w.pending})` : ""}`, w.rejected]) {
      const td = document.createElement("td");
      td.textContent = String(value);
      tr.append(td);
    }
    return tr;
  }));
}

async function postMining(body) {
  const response = await fetch("/api/mining", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const state = await response.json();
  if (!response.ok) throw new Error(state.error || `Hog returned ${response.status}`);
  return state;
}

async function refreshMining() {
  try {
    const response = await fetch("/api/mining", { credentials: "same-origin" });
    paintMining(await response.json());
  } catch (err) {
    setText("mining-error", err instanceof Error ? err.message : String(err));
  }
}

function holdLauncherNote(text) {
  miningLauncherHold = Date.now() + 8000;
  setText("mining-launcher-note", text);
}

async function chooseMiningLauncher(id) {
  try {
    miningLauncherHold = 0;
    paintMining(await postMining({ launcher: { op: "select", id } }));
  } catch (err) {
    holdLauncherNote(err instanceof Error ? err.message : String(err));
    refreshMining();
  }
}

async function removeMiningLauncher(id) {
  try {
    miningLauncherHold = 0;
    paintMining(await postMining({ launcher: { op: "remove", id } }));
  } catch (err) {
    holdLauncherNote(err instanceof Error ? err.message : String(err));
  }
}

async function saveMiningLauncher(event) {
  event.preventDefault();
  const name = $("mining-launcher-name");
  const path = $("mining-launcher-path");
  if (!name || !path) return;
  try {
    const state = await postMining({ launcher: { op: "add", name: name.value, script: path.value } });
    name.value = "";
    path.value = "";
    miningLauncherHold = 0;
    paintMining(state);
  } catch (err) {
    holdLauncherNote(err instanceof Error ? err.message : String(err));
  }
}

async function saveMiningAddress() {
  const input = $("mining-address");
  if (!input) return;
  const value = input.value.trim();
  if (value && !MINING_ADDRESS_RE.test(value)) {
    setText("mining-address-note", "A Warthog address is 48 hex characters (0-9, a-f).");
    input.setAttribute("aria-invalid", "true");
    return;
  }
  try {
    const state = await postMining({ address: value });
    input.removeAttribute("aria-invalid");
    miningAddressDirty = false;
    paintMining(state);
  } catch (err) {
    input.setAttribute("aria-invalid", "true");
    setText("mining-address-note", err instanceof Error ? err.message : String(err));
  }
}

(function wireMining() {
  const button = $("mining-toggle");
  if (!button) return;
  button.addEventListener("click", async () => {
    if (button.dataset.busy) return;
    button.dataset.busy = "1";
    button.disabled = true;
    const enabled = button.getAttribute("aria-pressed") !== "true";
    try {
      paintMining(await postMining({ enabled }));
    } catch (err) {
      delete button.dataset.busy;
      button.disabled = false;
      setText("mining-error", err instanceof Error ? err.message : String(err));
    }
  });
  const input = $("mining-address");
  if (input) {
    input.addEventListener("input", () => {
      miningAddressDirty = true;
      const value = input.value.trim();
      const shaped = !value || MINING_ADDRESS_RE.test(value);
      input.toggleAttribute("aria-invalid", !shaped);
      setText("mining-address-note", !value
        ? "Paste the address you want block rewards paid to."
        : shaped ? "Press Save to check it and use it." : `${value.length}/48 hex characters.`);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") saveMiningAddress();
    });
  }
  const save = $("mining-address-save");
  if (save) save.addEventListener("click", saveMiningAddress);
  const launcherForm = $("mining-launcher-add");
  if (launcherForm) launcherForm.addEventListener("submit", saveMiningLauncher);
  for (const id of ["mining-launcher-name", "mining-launcher-path"]) {
    const field = $(id);
    if (!field) continue;
    field.addEventListener("input", () => { miningLauncherHold = 0; });
  }
  const copy = $("mining-command-copy");
  if (copy) {
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("mining-command").textContent);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Copy failed";
      }
      setTimeout(() => { copy.textContent = "Copy"; }, 1500);
    });
  }
  for (const radio of document.querySelectorAll('input[name="mining-network"]')) {
    radio.addEventListener("change", async () => {
      if (!radio.checked) return;
      try {
        paintMining(await postMining({ network: radio.value }));
      } catch (err) {
        setText("mining-error", err instanceof Error ? err.message : String(err));
      }
    });
  }
  const allow = $("mining-tailnet-allow");
  if (allow) {
    allow.addEventListener("change", async () => {
      try {
        paintMining(await postMining({ tailnet: allow.checked }));
      } catch (err) {
        allow.checked = !allow.checked;
        setText("mining-error", err instanceof Error ? err.message : String(err));
      }
    });
  }
  const remoteCopy = $("mining-remote-copy");
  if (remoteCopy) {
    remoteCopy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("mining-remote-command").textContent);
        remoteCopy.textContent = "Copied";
      } catch {
        remoteCopy.textContent = "Copy failed";
      }
      setTimeout(() => { remoteCopy.textContent = "Copy"; }, 1500);
    });
  }
  const openMainnet = $("mining-open-mainnet");
  if (openMainnet) openMainnet.addEventListener("click", () => openUrl("https://browser-node.netlify.app/"));
  const open = $("mining-open-node");
  if (open) open.addEventListener("click", () => openUrl("https://browser-node.netlify.app/?network=defi"));
  const dash = $("mining-dashboard");
  if (dash) {
    dash.addEventListener("click", (event) => {
      event.preventDefault();
      openUrl("http://127.0.0.1:4014/");
    });
  }
  setInterval(() => {
    const pane = $("settings-mining");
    if (pane && !pane.hidden && !$("browser-settings").hidden) refreshMining();
  }, 3000);
})();
