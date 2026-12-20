// 自动发布守望：盯着写作库、随笔文件夹、「纪遇的花」页面卡片和英文笔记源，停手 3 分钟后自动跑一次 publish.mjs
// 用法：node tools/watch.mjs   （开机自启由启动文件夹里的 vbs 负责）
// 日志：tools/publish.log
import { watch, existsSync, readFileSync, writeFileSync, appendFileSync, statSync, unlinkSync } from "node:fs";
import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const configPath = join(root, "publish-config.json");
const logPath = join(root, "tools", "publish.log");
const lockPath = join(root, "tools", "watch.lock");
const QUIET_MS = 3 * 60 * 1000;   // 停手 3 分钟后发布
const RETRY_MS = 10 * 60 * 1000;  // 失败 10 分钟后再试
const MAX_LOG = 300 * 1024;

let config = {};
try { config = JSON.parse(readFileSync(configPath, "utf8")); } catch (e) {}
const sourceDir = String(config.sourceDir || "").replace(/\\/g, "/");
const notesDir = String(config.notesDir || join(sourceDir, "..", "随笔")).replace(/\\/g, "/");
const cardsDir = String(config.cardsDir || join(sourceDir, "..", "纪遇的花")).replace(/\\/g, "/");
const englishDir = join(root, "english-src");

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
}
function log(msg) {
  const line = "[" + stamp() + "] " + msg + "\n";
  try {
    if (existsSync(logPath) && statSync(logPath).size > MAX_LOG) writeFileSync(logPath, "", "utf8");
    appendFileSync(logPath, line, "utf8");
  } catch (e) {}
}

// 单实例
try {
  const pid = parseInt(readFileSync(lockPath, "utf8"), 10);
  if (pid) { process.kill(pid, 0); log("已经有一个守望在运行（pid " + pid + "），这次退出"); process.exit(0); }
} catch (e) {}
writeFileSync(lockPath, String(process.pid));
function cleanup() { try { unlinkSync(lockPath); } catch (e) {} }
process.on("exit", cleanup);
process.on("SIGINT", () => { cleanup(); process.exit(0); });
process.on("SIGTERM", () => { cleanup(); process.exit(0); });

if (!sourceDir || !existsSync(sourceDir)) {
  log("写作库路径不存在：" + sourceDir + "，守望退出");
  process.exit(1);
}

let timer = null;
let running = false;
let pending = false;
let retries = 0;

function ignore(name) {
  if (!name) return true;
  const n = String(name);
  if (!n.toLowerCase().endsWith(".md")) return true;
  if (n.startsWith("_")) return true;
  return false;
}

function schedule(ms, why) {
  clearTimeout(timer);
  timer = setTimeout(runPublish, ms);
  if (why) log("已排期：" + why + "，" + Math.round(ms / 60000) + " 分钟后发布");
}

function runPublish() {
  if (running) { pending = true; return; }
  running = true;
  log("开始发布");
  const child = spawn(process.execPath, [join(root, "tools", "publish.mjs")], { cwd: root, windowsHide: true });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  child.on("close", (code) => {
    running = false;
    const tail = out.trim().split("\n").filter(Boolean).slice(-5).join(" | ");
    if (code === 0) {
      retries = 0;
      log("发布完成：" + tail);
    } else {
      retries += 1;
      log("发布失败（exit " + code + "）：" + tail);
      if (retries <= 6) schedule(RETRY_MS, "重试第 " + retries + " 次");
      else log("连续失败，先停手，等下次改动");
    }
    if (pending) { pending = false; schedule(5000, "补一次"); }
  });
  child.on("error", (e) => {
    running = false;
    log("启动发布脚本失败：" + e.message);
  });
}

function onChange(dir) {
  return function (event, name) {
    if (ignore(name)) return;
    retries = 0;
    log("检测到改动：" + name + "（" + dir + "）");
    schedule(QUIET_MS, "停手后");
  };
}

const dirs = [
  { label: "写作库", dir: sourceDir },
  { label: "随笔", dir: notesDir },
  { label: "纪遇的花", dir: cardsDir },
  { label: "英文笔记", dir: englishDir }
].filter(function (item, index, all) {
  return item.dir && all.findIndex(function (x) { return x.dir === item.dir; }) === index;
});
log("守望启动，盯着：" + dirs.map(function (item) { return item.label + "：" + item.dir; }).join("；"));
try {
  for (const item of dirs) {
    if (existsSync(item.dir)) {
      watch(item.dir, { persistent: true }, onChange(item.dir));
    } else {
      log(item.label + "文件夹暂不存在，启动时未监听：" + item.dir);
    }
  }
} catch (e) {
  log("无法监听文件夹：" + e.message);
  process.exit(1);
}

// 启动时补一次：关机期间写的东西也能发出去
schedule(20000, "启动检查");
