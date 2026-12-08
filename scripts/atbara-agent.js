"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const readline = require("readline/promises");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(os.homedir(), "atbara-build-system");
const ENDPOINT = "https://slsmzedxtjpeuouokrxo.supabase.co/functions/v1/atbara-termux-bridge";
const CONFIG = path.join(os.homedir(), ".config/atbara-bridge");
const TOKEN_FILE = path.join(CONFIG, "supabase-token");
const BACKUPS = path.join(CONFIG, "backups");
const MAX_FILE = 120 * 1024;
const POLL_MS = 5000;
const REQUEST_TIMEOUT = 15000;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const clip = value => String(value ?? "").slice(0, 9000);

function token() {
  const st = fs.lstatSync(TOKEN_FILE);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error("ملف الاتصال غير آمن");
  if ((st.mode & 0o077) !== 0) throw new Error("صلاحيات ملف الاتصال يجب أن تكون 600");
  const value = fs.readFileSync(TOKEN_FILE, "utf8").trim();
  if (!value || value.length > 4096) throw new Error("رمز الاتصال غير صالح");
  return value;
}

async function request(body) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-bridge-token": token()
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT)
  });

  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); }
  catch { data = { error: "استجابة غير مفهومة من الخادم" }; }

  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }
  return data;
}

function safePath(relative) {
  if (typeof relative !== "string" || !relative.trim()) {
    throw new Error("مسار الملف غير صالح");
  }
  if (relative.includes("\0") || path.isAbsolute(relative)) {
    throw new Error("المسار المطلق أو غير الصالح ممنوع");
  }

  const normalized = relative.replace(/\\/g, "/");
  const parts = normalized.split("/");
  const forbidden = /^(\.git|node_modules|\.next|\.turbo|\.vercel|\.atbara-agent-backups)$/i;
  const secret = /(^\.env($|\.)|secret|credential|private[-_.]?key|service[-_.]?role|supabase[-_.]?token|\.pem$|\.key$|\.p12$|\.pfx$)/i;

  for (const part of parts) {
    if (!part || part === "." || part === ".." ||
        forbidden.test(part) || secret.test(part)) {
      throw new Error("المسار محظور لأسباب أمنية");
    }
  }

  const target = path.resolve(ROOT, ...parts);
  if (!target.startsWith(ROOT + path.sep)) {
    throw new Error("المسار خارج المشروع");
  }

  let current = ROOT;
  for (const part of parts) {
    current = path.join(current, part);
    try {
      const st = fs.lstatSync(current);
      if (st.isSymbolicLink()) throw new Error("الروابط الرمزية ممنوعة");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }

  const parent = path.dirname(target);
  const realParent = fs.realpathSync(parent);
  if (realParent !== ROOT && !realParent.startsWith(ROOT + path.sep)) {
    throw new Error("مجلد الملف خارج المشروع");
  }

  return target;
}

function regularFile(target) {
  const st = fs.lstatSync(target);
  if (!st.isFile() || st.isSymbolicLink()) {
    throw new Error("الهدف ليس ملفاً عادياً آمناً");
  }
  if (st.size > MAX_FILE) throw new Error("الملف أكبر من الحد المسموح");
  return st;
}

function backup(target, relative) {
  if (!fs.existsSync(target)) return null;
  regularFile(target);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const destination = path.join(
    BACKUPS,
    stamp + "-" + crypto.randomBytes(4).toString("hex"),
    relative
  );

  fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
  fs.copyFileSync(target, destination, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(destination, 0o600);
  return destination;
}

function run(command, args, timeout = 30000) {
  return execFileSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    timeout,
    maxBuffer: 2 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CI: "1" }
  });
}

function handle(command, payload = {}) {
  switch (command) {
    case "ATBARA:PING":
      return "Atbara Agent متصل وجاهز.";

    case "ATBARA:STATUS":
    case "ATBARA:GIT_STATUS":
      return clip(run("git", ["status", "--short"]));

    case "ATBARA:DIFF":
    case "ATBARA:GIT_DIFF":
      return clip(run("git", ["diff", "--stat"]));

    case "ATBARA:BUILD":
      return clip(run("npx", [
        "--yes", "--package=pnpm@9.15.0",
        "pnpm", "--filter", "web", "build"
      ], 300000));

    case "ATBARA:FILE_READ": {
      const target = safePath(payload.path);
      regularFile(target);
      return fs.readFileSync(target, "utf8");
    }

    case "ATBARA:FILE_READ_RANGE": {
      const target = safePath(payload.path);
      regularFile(target);
      const content = fs.readFileSync(target, "utf8");
      const offset = Number.isInteger(payload.offset) && payload.offset >= 0
        ? payload.offset : 0;
      const limit = Number.isInteger(payload.limit) && payload.limit > 0
        ? Math.min(payload.limit, 7500) : 7500;

      if (offset > content.length) throw new Error("موضع القراءة خارج الملف");
      const nextOffset = Math.min(offset + limit, content.length);

      return JSON.stringify({
        path: payload.path,
        offset,
        nextOffset,
        totalLength: content.length,
        done: nextOffset >= content.length,
        content: content.slice(offset, nextOffset)
      });
    }

    case "ATBARA:FILE_WRITE": {
      const target = safePath(payload.path);
      if (typeof payload.content !== "string") {
        throw new Error("محتوى الملف غير صالح");
      }
      if (Buffer.byteLength(payload.content, "utf8") > MAX_FILE) {
        throw new Error("حجم الملف أكبر من الحد المسموح");
      }
      if (!fs.existsSync(path.dirname(target))) {
        throw new Error("مجلد الملف غير موجود");
      }

      if (fs.existsSync(target)) regularFile(target);
      const saved = backup(target, payload.path);
      const temp = path.join(
        path.dirname(target),
        ".atbara-tmp-" + crypto.randomBytes(12).toString("hex")
      );

      let fd;
      try {
        fd = fs.openSync(temp, "wx", 0o600);
        fs.writeFileSync(fd, payload.content, "utf8");
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = null;

        if (fs.existsSync(target)) regularFile(target);
        fs.renameSync(temp, target);
      } catch (error) {
        if (fd !== null && fd !== undefined) {
          try { fs.closeSync(fd); } catch {}
        }
        try { fs.unlinkSync(temp); } catch {}
        throw error;
      }

      return "تم تحديث الملف: " + payload.path +
        (saved ? "\nتم حفظ نسخة احتياطية خارج المشروع." : "\nتم إنشاء ملف جديد.");
    }

    case "ATBARA:FILE_DELETE":
      throw new Error("الحذف عن بُعد معطل حالياً لحماية ملفات المشروع.");

    case "ATBARA:GIT_COMMIT_PUSH":
      throw new Error("الرفع التلقائي معطل حتى اعتماد آلية Git آمنة.");

    default:
      throw new Error("الأمر غير مسموح: " + String(command));
  }
}

async function main() {
  if (process.argv[2] !== "--run") {
    console.log("Atbara Agent متوقف افتراضياً.");
    console.log("لن يتم الاتصال بـ Supabase أو استلام أي مهام.");
    console.log("التشغيل يتطلب موافقة صريحة باستخدام --run.");
    return;
  }

  console.log("Atbara Agent - وضع الحماية");
  console.log("لن يتم تشغيله قبل مراجعة قائمة المهام.");
  let stopping = false;

  process.on("SIGINT", () => { stopping = true; });
  process.on("SIGTERM", () => { stopping = true; });

  while (!stopping) {
    try {
      const claimed = await request({ action: "claim" });
      const item = claimed.command &&
        typeof claimed.command === "object" ? claimed.command : null;

      if (item && item.id && item.command) {
        console.log("تم استلام مهمة:", item.command);
        let status = "completed";
        let result;

        const terminal = readline.createInterface({
          input: process.stdin,
          output: process.stdout
        });

        try {
          const answer = await terminal.question(
            "هل توافق على تنفيذ هذه المهمة؟ (yes/no): "
          );

          if (!["yes", "y"].includes(answer.trim().toLowerCase())) {
            status = "failed";
            result = "تم رفض المهمة محلياً ولم يتم تنفيذها.";
          } else {
            result = handle(item.command, item.payload || {});
          }
        } catch (error) {
          status = "failed";
          result = error.message || String(error);
        } finally {
          terminal.close();
        }

        await request({
          action: "complete",
          id: item.id,
          status,
          result: clip(result)
        });

        console.log("نتيجة المهمة:", status);
      }
    } catch (error) {
      console.log("تعذر الاتصال:", error.message);
    }

    if (!stopping) await sleep(POLL_MS);
  }

  console.log("تم إيقاف Atbara Agent بأمان.");
}

main().catch(error => {
  console.error("تعذر تشغيل الوكيل:", error.message);
  process.exitCode = 1;
});
