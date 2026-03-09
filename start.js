#!/usr/bin/env node
// start.js — универсальный запуск для любого хостинга
// 1. Собирает фронтенд если dist/ не существует или устарел
// 2. Запускает Express сервер

const { execSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const distPath = path.join(__dirname, "dist");
const indexHtml = path.join(distPath, "index.html");

console.log("=== Crazydrift Planner Startup ===");
console.log("Node:", process.version);
console.log("PORT:", process.env.PORT || "3000");
console.log("dist exists:", fs.existsSync(indexHtml));

// Build if dist doesn't exist
if (!fs.existsSync(indexHtml)) {
  console.log("\n📦 Building frontend...");
  try {
    execSync("npm run build", { stdio: "inherit", cwd: __dirname });
    console.log("✅ Build complete");
  } catch (e) {
    console.error("❌ Build failed:", e.message);
    process.exit(1);
  }
} else {
  console.log("✅ dist/ already built, skipping build");
}

console.log("\n🚀 Starting Express server...");
// Spawn server as child so signals propagate
const server = spawn("node", ["server/index.cjs"], {
  stdio: "inherit",
  cwd: __dirname,
  env: process.env,
});

server.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => server.kill("SIGTERM"));
process.on("SIGINT",  () => server.kill("SIGINT"));
