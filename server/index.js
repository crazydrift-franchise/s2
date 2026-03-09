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
  try {
    let page = 1, allClients = [];
    while (true) {
      const r = await fetch(
        `https://api.yclients.com/api/v1/clients/${companyId}?page=${page}&count=200`,
        { headers: { "Accept": "application/vnd.yclients.v2+json", "Authorization": `Bearer ${partnerToken}, User ${userToken}` } }
      );
      const rawText = await r.text();
      let data = {};
      try { data = JSON.parse(rawText); } catch (_) {
        return res.status(502).json({ error: `YClients вернул не-JSON (HTTP ${r.status})` });
      }
      if (!data.success)
        return res.status(400).json({ error: data.meta?.message || "YClients API error" });
      const batch = data.data ?? [];
      allClients.push(...batch);
      if (batch.length < 200 || page >= 50) break;
      page++;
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
      existing.push({ id: genId(), name: yc.name || yc.phone || "Без имени", phone: fmt(yc.phone), email: yc.email || undefined, source: "yclients", notes: yc.comment || undefined, createdAt: new Date().toISOString().slice(0, 10), tags: ["yclients"] });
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
    res.json({ ok: true, total: allClients.length, added, skipped: allClients.length - added });
  } catch (err) {
    console.error("YClients sync error:", err);
    res.status(500).json({ error: String(err.message) });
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
