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

    case "ATBARA:GIT_COMMIT_PUSH": {
      const approvedPath = "apps/web/src/app/engineering/ai-estimate-actions.ts";

      if (payload.approved !== true) {
        throw new Error("يلزم اعتماد صريح للمهمة قبل الرفع.");
      }
      if (payload.path !== approvedPath) {
        throw new Error("هذا الملف غير موجود في قائمة الملفات المسموح برفعها.");
      }

      const branch = run("git", ["branch", "--show-current"]).trim();
      if (branch !== "main") {
        throw new Error("تم رفض الرفع: الفرع الحالي ليس main.");
      }

      const remote = run("git", ["remote", "get-url", "origin"]).trim();
      const allowedRemotes = [
        "https://github.com/GitHub-099m/atbara-build-system.git",
        "git@github.com:GitHub-099m/atbara-build-system.git"
      ];
      if (!allowedRemotes.includes(remote)) {
        throw new Error("تم رفض الرفع: عنوان المستودع غير مطابق.");
      }

      const staged = run("git", ["diff", "--cached", "--name-only"]).trim();
      if (staged) {
        throw new Error("هناك ملفات مجهزة مسبقاً في Git. ألغِ تجهيزها يدوياً قبل المحاولة.");
      }

      const status = run("git", ["status", "--short", "--", approvedPath]).trim();
      if (!status) {
        throw new Error("الملف المعتمد لا يحتوي على تغييرات لرفعها.");
      }

      run("git", ["add", "--", approvedPath]);
      const stagedAfter = run("git", ["diff", "--cached", "--name-only"])
        .trim().split("\\n").filter(Boolean);

      if (stagedAfter.length !== 1 || stagedAfter[0] !== approvedPath) {
        throw new Error("فشل التحقق من الملفات المجهزة؛ لم يتم إنشاء commit.");
      }

      run("git", ["diff", "--cached", "--check"]);
      run("git", ["commit", "-m", "fix: secure engineering AI estimate actions"], 60000);
      const commit = run("git", ["rev-parse", "--short", "HEAD"]).trim();
      run("git", ["push", "origin", "HEAD:refs/heads/main"], 120000);

      return "تم رفع الملف المعتمد فقط إلى main. Commit: " + commit;
    }

    case "ATBARA:FILE_LIST": {
      const target = safePath(payload.path);
      const st = fs.lstatSync(target);
      if (!st.isDirectory() || st.isSymbolicLink()) {
        throw new Error("المسار ليس مجلداً عادياً آمناً");
      }
      const entries = fs.readdirSync(target, { withFileTypes: true }).map(entry => ({
        name: entry.name,
        type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other"
      }));
      return JSON.stringify(entries);
    }

    case "ATBARA:GIT_COMMIT_PUSH_BATCH": {
      const allowedPaths = new Set([
        ".gitignore",
        "apps/web/src/app/companies/actions.ts",
        "apps/web/src/app/companies/ai-actions.ts",
        "apps/web/src/app/finance/actions.ts",
        "apps/web/src/app/finance/page.tsx",
        "docs/database-drift-audit-2026-12-08.md",
        "scripts/atbara-agent.js",
        "supabase/functions/atbara-termux-bridge/index.ts",
        "supabase/legacy/0001_initial_schema.sql",
        "supabase/migrations/0001_initial_schema.sql",
        "supabase/migrations/20261207003311_allow_gemini_company_ai_usage.sql",
        "supabase/migrations/20261208051159_serialize_contractor_payment_reassignments.sql",
        "supabase/migrations/20261208100911_harden_stage_progress_trigger_search_paths.sql",
        "supabase/migrations/20261208101146_fix_company_invitation_email_domain_regex.sql",
        "supabase/migrations/20261208134531_prevent_cross_member_contractor_bid_edits.sql",
        "supabase/migrations/20261208134755_remove_duplicate_project_task_bid_checks.sql",
        "supabase/migrations/20261208142619_prevent_duplicate_pending_company_invitations.sql",
        "supabase/migrations/20261209075352_validate_company_slug_on_creation.sql",
        "supabase/migrations/20261209080550_optimize_ai_usage_events_rls_policy.sql",
        "supabase/migrations/20261209090723_support_direct_contractor_task_payments.sql",
        "supabase/migrations/20261209100946_allow_reviewed_agent_file_list_and_batch_push_commands.sql",
        "apps/web/src/app/page.tsx",
        "apps/web/src/app/components/progress-board.tsx",
        "apps/web/src/app/engineering/engineering-ai-boq-preview.tsx",
        "apps/web/src/app/engineering/engineering-ai-workspace.tsx",
        "apps/web/src/app/engineering/page.tsx",
        "apps/web/src/app/globals.css",
        "apps/web/src/app/layout.tsx",
        "apps/web/src/app/login/page.tsx",
        "apps/web/src/app/projects/[id]/execution/actions.ts",
        "apps/web/src/lib/ai-providers.ts",
        "packages/engineering/src/trade-takeoff.ts",
        "packages/engineering/tests/engineering.test.ts",
        "apps/web/src/app/components/actions.ts",
        "apps/web/src/app/components/page.tsx",
        "apps/web/src/app/components/progress-board.module.css",
        "apps/web/src/app/engineering/cad-actions.ts",
        "apps/web/src/app/engineering/cad-workspace.tsx",
        "apps/web/src/app/engineering/design-studio.tsx",
        "apps/web/src/app/home-layout-fix.css",
        "supabase/legacy/0001_initial_schema.legacy.sql",
        "supabase/migrations/20261207001000_sync_stage_progress_after_contractor_update.sql",
        "supabase/migrations/20261207014500_fix_project_financial_entry_scope.sql",
        "supabase/migrations/20261207023000_link_contractor_payments_to_awarded_bids.sql",
        "supabase/migrations/20261207030000_add_gemini_ai_provider.sql",
        "supabase/migrations/20261207032500_allow_gemini_company_ai_usage.sql"
      ]);

      if (payload.approved !== true) {
        throw new Error("يلزم اعتماد صريح قبل رفع مجموعة الملفات.");
      }
      if (!Array.isArray(payload.paths) || payload.paths.length < 1 || payload.paths.length > 30) {
        throw new Error("قائمة الملفات غير صالحة أو تتجاوز الحد المسموح.");
      }
      const paths = payload.paths;
      if (new Set(paths).size !== paths.length || paths.some(p => typeof p !== "string" || !allowedPaths.has(p))) {
        throw new Error("تحتوي القائمة على ملف مكرر أو غير معتمد للرفع.");
      }

      const branch = run("git", ["branch", "--show-current"]).trim();
      if (branch !== "main") throw new Error("تم رفض الرفع: الفرع الحالي ليس main.");
      const remote = run("git", ["remote", "get-url", "origin"]).trim();
      const allowedRemotes = [
        "https://github.com/GitHub-099m/atbara-build-system.git",
        "git@github.com:GitHub-099m/atbara-build-system.git"
      ];
      if (!allowedRemotes.includes(remote)) throw new Error("تم رفض الرفع: عنوان المستودع غير مطابق.");

      const expected = [...paths].sort();
      const stagedBefore = run("git", ["diff", "--cached", "--name-only", "--no-renames"])
        .trim().split("\n").filter(Boolean).sort();
      if (stagedBefore.length && JSON.stringify(stagedBefore) !== JSON.stringify(expected)) {
        throw new Error("هناك ملفات مجهزة مسبقاً خارج القائمة المعتمدة؛ أوقفنا العملية.");
      }

      const changed = paths.filter(p => run("git", ["status", "--short", "--", p]).trim());
      if (changed.length !== paths.length) {
        const missing = paths.filter(p => !changed.includes(p));
        throw new Error("بعض الملفات المحددة لا تحتوي على تغييرات: " + missing.join(", "));
      }

      const addablePaths = paths.filter(p => fs.existsSync(path.resolve(ROOT, p)));
      const missingPaths = paths.filter(p => !fs.existsSync(path.resolve(ROOT, p)));
      for (const p of missingPaths) {
        if (!stagedBefore.includes(p)) {
          throw new Error("مسار مفقود لم يُسجل حذفه مسبقاً في Git: " + p);
        }
      }
      if (addablePaths.length) {
        run("git", ["add", "-A", "--", ...addablePaths]);
      }
      const stagedAfter = run("git", ["diff", "--cached", "--name-only", "--no-renames"])
        .trim().split("\n").filter(Boolean).sort();
      if (JSON.stringify(stagedAfter) !== JSON.stringify(expected)) {
        throw new Error("فشل التحقق من قائمة الملفات المجهزة؛ لم يتم إنشاء commit.");
      }

      run("git", ["diff", "--cached", "--check"]);
      const message = typeof payload.message === "string" && payload.message.trim()
        ? payload.message.trim().slice(0, 120)
        : "chore: synchronize reviewed Atbara platform updates";
      run("git", ["commit", "-m", message], 60000);
      const commit = run("git", ["rev-parse", "--short", "HEAD"]).trim();
      run("git", ["push", "origin", "HEAD:refs/heads/main"], 120000);
      return "تم رفع الملفات المعتمدة فقط إلى main دون force push. Commit: " + commit;
    }

    case "ATBARA:GIT_DIFF_CHECK": {
      try { return run("git", ["diff", "--cached", "--check"]); }
      catch (error) { return String(error.stderr || error.message || error); }
    }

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

        try {
          result = handle(item.command, item.payload || {});
        } catch (error) {
          status = "failed";
          result = error.message || String(error);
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
