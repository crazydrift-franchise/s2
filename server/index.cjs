"use strict";
const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "planner.json");
const YCLIENTS_CONFIG_FILE = path.join(DATA_DIR, "yclients_config.json");

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

console.log(`[server] Starting on port ${PORT}`);
console.log(`[server] Data dir: ${DATA_DIR}`);
console.log(`[server] __dirname: ${__dirname}`);

app.use(express.json({ limit: "10mb" }));

// CORS + OPTIONS preflight
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Request logger
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Root health check (for Timeweb healthcheck) ─────────────────
app.get("/", (_req, res, next) => {
  // If Timeweb healthcheck hits /, return simple 200 JSON
  const ua = _req.headers["user-agent"] || "";
  if (ua.includes("kube-probe") || ua.includes("health") || _req.query.health !== undefined) {
    return res.json({ ok: true });
  }
  next(); // Otherwise serve index.html via SPA fallback
});

// ── Health check ────────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, port: PORT, dataDir: DATA_DIR, ts: new Date().toISOString() });
});

// ── Load data ───────────────────────────────────────────────────
app.get("/api/data", (_req, res) => {
  try {
    if (fs.existsSync(DATA_FILE)) {
      res.json(JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")));
    } else {
      res.json(null);
    }
  } catch (err) {
    console.error("Read error:", err);
    res.status(500).json({ error: "Failed to read data" });
  }
});

// ── Save data ───────────────────────────────────────────────────
app.post("/api/data", (req, res) => {
  try {
    const payload = req.body;
    payload.savedAt = new Date().toISOString();
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), "utf-8");
    res.json({ ok: true, savedAt: payload.savedAt });
  } catch (err) {
    console.error("Write error:", err);
    res.status(500).json({ error: "Failed to save data" });
  }
});

// ── Backup ──────────────────────────────────────────────────────
app.get("/api/backup", (_req, res) => {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      res.setHeader("Content-Disposition", `attachment; filename="planner_backup_${ts}.json"`);
      res.setHeader("Content-Type", "application/json");
      res.send(raw);
    } else {
      res.status(404).json({ error: "No data yet" });
    }
  } catch (err) {
    res.status(500).json({ error: "Failed to read backup" });
  }
});

// ── Restore ─────────────────────────────────────────────────────
app.post("/api/restore", (req, res) => {
  try {
    const payload = req.body;
    if (!payload || !payload.tasks) return res.status(400).json({ error: "Invalid backup" });
    payload.restoredAt = new Date().toISOString();
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), "utf-8");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to restore" });
  }
});

// ── YClients config ─────────────────────────────────────────────
app.get("/api/yclients/config", (_req, res) => {
  try {
    if (fs.existsSync(YCLIENTS_CONFIG_FILE)) {
      res.json(JSON.parse(fs.readFileSync(YCLIENTS_CONFIG_FILE, "utf-8")));
    } else {
      res.json({ partnerToken: "", userToken: "", companyId: "", autoSync: false, syncIntervalHours: 24 });
    }
  } catch {
    res.status(500).json({ error: "Failed to read yclients config" });
  }
});

app.post("/api/yclients/config", (req, res) => {
  try {
    fs.writeFileSync(YCLIENTS_CONFIG_FILE, JSON.stringify(req.body, null, 2), "utf-8");
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to save yclients config" });
  }
});

// ── YClients auth ───────────────────────────────────────────────
app.post("/api/yclients/auth", async (req, res) => {
  const { partnerToken, login, password } = req.body || {};
  if (!partnerToken || !login || !password)
    return res.status(400).json({ error: "partnerToken, login, password required" });
  try {
    const r = await fetch("https://api.yclients.com/api/v1/auth", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/vnd.yclients.v2+json",
        "Authorization": `Bearer ${partnerToken}`,
      },
      body: JSON.stringify({ login, password }),
    });
    const rawText = await r.text();
    console.log(`[YClients auth] HTTP ${r.status}: ${rawText.slice(0, 200)}`);
    let data = {};
    try { data = JSON.parse(rawText); } catch (_) {
      return res.status(502).json({ error: `YClients вернул не-JSON (HTTP ${r.status})`, raw: rawText.slice(0, 200) });
    }
    if (!r.ok)
      return res.status(r.status).json({ error: data.meta?.message || data.message || `HTTP ${r.status}` });
    if (data.success && data.data?.user_token)
      return res.json({ ok: true, userToken: data.data.user_token });
    res.status(401).json({ error: data.meta?.message || "Авторизация не удалась" });
  } catch (err) {
    console.error("[YClients auth] error:", err);
    res.status(500).json({ error: String(err.message) });
  }
});

// ── YClients sync ───────────────────────────────────────────────
app.post("/api/yclients/sync", async (req, res) => {
  const { partnerToken, userToken, companyId } = req.body || {};
  if (!partnerToken || !userToken || !companyId)
    return res.status(400).json({ error: "partnerToken, userToken, companyId required" });

  const headers = {
    "Accept": "application/vnd.yclients.v2+json",
    "Authorization": `Bearer ${partnerToken}, User ${userToken}`,
    "Content-Type": "application/json",
  };

  // Helper: fetch all pages from a YClients endpoint
  async function fetchAllPages(urlBase) {
    let page = 1, all = [];
    while (true) {
      const r = await fetch(`${urlBase}&page=${page}&count=200`, { headers });
      const text = await r.text();
      let data = {};
      try { data = JSON.parse(text); } catch(_) {
        throw new Error(`YClients вернул не-JSON (HTTP ${r.status}): ${text.slice(0,100)}`);
      }
      console.log(`[sync] GET ${urlBase} page=${page} HTTP=${r.status} success=${data.success}`);
      if (!data.success) {
        throw new Error(data.meta?.message || data.message || `HTTP ${r.status}`);
      }
      const batch = Array.isArray(data.data) ? data.data : [];
      all.push(...batch);
      if (batch.length < 200 || page >= 50) break;
      page++;
    }
    return all;
  }

  try {
    const { periodDays = 365 } = req.body || {};
    let allClients = [];
    let syncMethod = "clients";

    const dateFrom = new Date(Date.now() - periodDays * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const dateTo = new Date().toISOString().slice(0, 10);

    // Always fetch records (for booking data + fallback)
    let allRecords = [];
    try {
      allRecords = await fetchAllPages(
        `https://api.yclients.com/api/v1/records/${companyId}?start_date=${dateFrom}&end_date=${dateTo}&`
      );
      console.log(`[sync] Got ${allRecords.length} records`);
    } catch (recErr) {
      console.warn(`[sync] /records failed: ${recErr.message}`);
    }

    // Build booking map: phone -> [{serviceCategory, serviceName, date, status}]
    const bookingMap = {};
    for (const rec of allRecords) {
      const client = rec.client;
      if (!client) continue;
      const rawPhone = String(client.phone || "").replace(/\D/g, "");
      if (!rawPhone) continue;
      if (!bookingMap[rawPhone]) bookingMap[rawPhone] = [];
      const services = Array.isArray(rec.services) ? rec.services : [];
      services.forEach(svc => {
        bookingMap[rawPhone].push({
          serviceCategory: svc.category?.title || svc.category_id || null,
          serviceName: svc.title || svc.id || null,
          date: rec.date ? rec.date.slice(0, 10) : null,
          status: rec.attendance === 1 ? "visited" : rec.attendance === -1 ? "cancelled" : "booked",
        });
      });
      if (services.length === 0) {
        bookingMap[rawPhone].push({ date: rec.date?.slice(0, 10) || null, status: "booked" });
      }
    }

    // Try /clients endpoint first
    try {
      allClients = await fetchAllPages(
        `https://api.yclients.com/api/v1/clients/${companyId}?`
      );
      console.log(`[sync] Got ${allClients.length} clients via /clients`);
    } catch (clientsErr) {
      console.warn(`[sync] /clients failed: ${clientsErr.message} — extracting from records`);
      syncMethod = "records";
      const seen = new Set();
      for (const rec of allRecords) {
        const client = rec.client;
        if (!client) continue;
        const phone = String(client.phone || "").replace(/\D/g, "");
        if (!phone || seen.has(phone)) continue;
        seen.add(phone);
        allClients.push({ name: client.name || client.phone || "Без имени", phone: client.phone, email: client.email || "", comment: client.comment || "" });
      }
      console.log(`[sync] Extracted ${allClients.length} unique clients from records`);
    }

    let plannerData = { contacts: [], touchTasks: [], tasks: [] };
    if (fs.existsSync(DATA_FILE)) plannerData = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
    const existing = plannerData.contacts || [];
    const existingPhones = new Set(existing.map(c => c.phone?.replace(/\D/g, "")));
    const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
    const fmt = (raw) => {
      const d = String(raw || "").replace(/\D/g, "");
      let n = d;
      if (n.startsWith("8") && n.length === 11) n = "7" + n.slice(1);
      if (n.startsWith("7") && n.length === 11) return `+7 ${n.slice(1,4)} ${n.slice(4,7)} ${n.slice(7,9)} ${n.slice(9,11)}`;
      if (n.length === 10) return `+7 ${n.slice(0,3)} ${n.slice(3,6)} ${n.slice(6,8)} ${n.slice(8,10)}`;
      return raw;
    };
    let added = 0;
    for (const yc of allClients) {
      const rawPhone = String(yc.phone || "").replace(/\D/g, "");
      if (!rawPhone || existingPhones.has(rawPhone)) continue;
      existingPhones.add(rawPhone);
      const phoneDigits = String(yc.phone || "").replace(/\D/g, "");
      const bookings = bookingMap[phoneDigits] || [];
      // Count actual visits (attendance=1 means visited)
      const visitedCount = bookings.filter(b => b.status === "visited").length;
      existing.push({ id: genId(), name: yc.name || yc.phone || "Без имени", phone: fmt(yc.phone), email: yc.email || undefined, source: "yclients", notes: yc.comment || undefined, createdAt: new Date().toISOString().slice(0, 10), tags: bookings.length > 0 ? ["yclients", "Были покупки"] : ["yclients"], yclientsBookings: bookings.slice(0, 10), hasYclientsBooking: bookings.length > 0, yclientsVisitCount: visitedCount || undefined });
      added++;
    }
    plannerData.contacts = existing;
    plannerData.savedAt = new Date().toISOString();
    fs.writeFileSync(DATA_FILE, JSON.stringify(plannerData, null, 2), "utf-8");
    if (fs.existsSync(YCLIENTS_CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(YCLIENTS_CONFIG_FILE, "utf-8"));
      Object.assign(cfg, { lastSync: new Date().toISOString(), lastSyncAdded: added, lastSyncTotal: allClients.length });
      fs.writeFileSync(YCLIENTS_CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf-8");
    }
    res.json({ ok: true, total: allClients.length, added, skipped: allClients.length - added, method: syncMethod });
  } catch (err) {
    console.error("YClients sync error:", err);
    res.status(500).json({ error: String(err.message) });
  }
});

// ── CallerAPI — enrich phone ────────────────────────────────────
const CALLER_API_KEY = process.env.CALLER_API_KEY || "d80bd63c-e5c8-4231-b4ce-02bcd1f17861";
const CALLER_BASE = "https://api.callerapi.com/api";

app.post("/api/enrich/:contactId", async (req, res) => {
  try {
    const { contactId } = req.params;
    console.log(`[CallerAPI] enrich request for contactId=${contactId}`);
    console.log(`[CallerAPI] DATA_FILE=${DATA_FILE}, exists=${fs.existsSync(DATA_FILE)}`);

    // Load current data — if file missing, contacts array is empty
    let data = {};
    let contacts = [];
    if (fs.existsSync(DATA_FILE)) {
      try {
        data = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
        contacts = Array.isArray(data.contacts) ? data.contacts : [];
      } catch (parseErr) {
        console.error("[CallerAPI] Failed to parse DATA_FILE:", parseErr);
        return res.status(500).json({ error: "Ошибка чтения данных: " + String(parseErr.message) });
      }
    } else {
      console.warn("[CallerAPI] DATA_FILE not found:", DATA_FILE);
      return res.status(404).json({ error: "Файл данных не найден. Сохраните данные через приложение сначала." });
    }

    const contact = contacts.find(c => c.id === contactId);
    if (!contact) {
      console.warn(`[CallerAPI] Contact not found: ${contactId}. Total contacts: ${contacts.length}`);
      return res.status(404).json({ error: `Контакт не найден (id=${contactId}). Контактов в базе: ${contacts.length}` });
    }

    // Normalise phone — digits only
    const clean = (contact.phone || "").replace(/\D/g, "");
    console.log(`[CallerAPI] Phone raw="${contact.phone}" clean="${clean}"`);
    if (!clean || clean.length < 7) {
      return res.status(400).json({ error: `Некорректный номер телефона: "${contact.phone}"` });
    }

    // Parallel requests: info + photo
    console.log(`[CallerAPI] Calling API for phone ${clean}`);
    const [infoRes, picRes] = await Promise.allSettled([
      fetch(`${CALLER_BASE}/phone/info/${clean}`, { headers: { "x-auth": CALLER_API_KEY } }),
      fetch(`${CALLER_BASE}/phone/pic/${clean}`,  { headers: { "x-auth": CALLER_API_KEY } }),
    ]);

    // Log raw API responses for debugging
    let info = null, infoStatus = null, infoText = null;
    if (infoRes.status === "fulfilled") {
      infoStatus = infoRes.value.status;
      if (infoRes.value.ok) {
        infoText = await infoRes.value.text();
        try { info = JSON.parse(infoText); } catch { info = { _raw: infoText }; }
      } else {
        infoText = await infoRes.value.text();
      }
    } else {
      infoStatus = "network-error";
      infoText = String(infoRes.reason);
    }
    console.log(`[CallerAPI] info response: status=${infoStatus}, body=${String(infoText).slice(0, 300)}`);

    let pic = null;
    if (picRes.status === "fulfilled" && picRes.value.ok) {
      pic = await picRes.value.text();
    }

    const enriched = {
      callerName:  info?.callapp?.name || info?.truecaller?.name || info?.eyecon?.name
                   || info?.name || null,
      provider:    info?.truecaller?.provider || info?.operator || null,
      photo:       pic && pic.length > 100 ? `data:image/jpeg;base64,${pic}` : null,
      spamScore:   info?.callapp?.spamScore || info?.spam_score || 0,
      enrichedAt:  new Date().toISOString(),
      apiStatus:   infoStatus,
      raw:         info,
    };

    console.log(`[CallerAPI] enriched result: callerName=${enriched.callerName}, provider=${enriched.provider}`);

    // Persist callerInfo into the contact record
    const updated = contacts.map(c =>
      c.id === contactId ? { ...c, callerInfo: enriched } : c
    );
    fs.writeFileSync(DATA_FILE, JSON.stringify({ ...data, contacts: updated }, null, 2));

    res.json({ success: true, data: enriched });
  } catch (err) {
    console.error("[CallerAPI] Unexpected error:", err);
    res.status(500).json({ error: "Ошибка: " + String(err.message), stack: String(err.stack).slice(0,500) });
  }
});

// ── Catch unknown /api/* before static ─────────────────────────
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// ── Serve static frontend ───────────────────────────────────────
const distPath = path.resolve(__dirname, "..", "dist");
console.log(`[server] Serving static from: ${distPath}, exists: ${fs.existsSync(distPath)}`);
app.use(express.static(distPath));

// ── SPA fallback ────────────────────────────────────────────────
app.get("*", (_req, res) => {
  const indexPath = path.join(distPath, "index.html");
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(503).send("Frontend not built. Run: npm run build");
  }
});

// Catch unhandled errors so container doesn't silently die
process.on("uncaughtException", (err) => {
  console.error("[FATAL] Uncaught exception:", err);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error("[FATAL] Unhandled rejection:", reason);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Server running on http://0.0.0.0:${PORT}`);
  console.log(`✅ Health check: http://0.0.0.0:${PORT}/api/health`);
});

// ── Auto-sync scheduler (runs at 22:05 Moscow time daily) ──────
function runAutoSync() {
  if (!fs.existsSync(YCLIENTS_CONFIG_FILE)) return;
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(YCLIENTS_CONFIG_FILE, "utf-8")); } catch { return; }
  if (!cfg.autoSync || !cfg.partnerToken || !cfg.userToken || !cfg.companyId) return;

  console.log("[AutoSync] Starting scheduled YClients sync...");

  // Reuse sync logic by making internal HTTP request
  const postData = JSON.stringify({ partnerToken: cfg.partnerToken, userToken: cfg.userToken, companyId: cfg.companyId });
  const http = require("http");
  const req = http.request({
    hostname: "127.0.0.1", port: PORT, path: "/api/yclients/sync", method: "POST",
    headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(postData) }
  }, (res) => {
    let body = "";
    res.on("data", chunk => body += chunk);
    res.on("end", () => {
      try {
        const data = JSON.parse(body);
        console.log(`[AutoSync] Done: total=${data.total} added=${data.added}`);
      } catch { console.log("[AutoSync] Response:", body.slice(0, 200)); }
    });
  });
  req.on("error", err => console.error("[AutoSync] Error:", err.message));
  req.write(postData);
  req.end();
}

// Check every minute if it's 22:05 Moscow time
setInterval(() => {
  const now = new Date();
  // Moscow = UTC+3
  const moscowHour = (now.getUTCHours() + 3) % 24;
  const moscowMin = now.getUTCMinutes();
  if (moscowHour === 22 && moscowMin === 5) {
    const today = now.toISOString().slice(0, 10);
    // Prevent running twice in the same minute
    if (global._lastAutoSync !== today + "22:05") {
      global._lastAutoSync = today + "22:05";
      runAutoSync();
    }
  }
}, 60 * 1000);

console.log("[AutoSync] Scheduler started — will sync at 22:05 Moscow time if autoSync enabled");
