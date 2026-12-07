const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const envFile = path.join(root, "apps/web/.env.local");
const tokenFile = path.join(process.env.HOME, ".config/atbara-bridge/supabase-token");

function readEnv(name) {
  const content = fs.readFileSync(envFile, "utf8");
  const line = content.split(/\r?\n/).find(x => x.trim().startsWith(name + "="));
  return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : "";
}

const url = readEnv("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const token = fs.readFileSync(tokenFile, "utf8").trim();
const endpoint = url.replace(/\/$/, "") + "/functions/v1/atbara-termux-bridge";

if (!url || !anonKey || !token) {
  console.error("إعدادات الاتصال غير مكتملة.");
  process.exit(1);
}

async function request(body) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": anonKey,
      "Authorization": "Bearer " + anonKey,
      "x-bridge-token": token
    },
    body: JSON.stringify(body)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "HTTP " + response.status);
  return data;
}

function safeProjectPath(relativePath) {
  if (typeof relativePath !== "string" || !relativePath.trim())
    throw new Error("مسار الملف غير صالح");

  const target = path.resolve(root, relativePath);
  if (target !== root && !target.startsWith(root + path.sep))
    throw new Error("الوصول خارج مجلد المشروع ممنوع");

  const parts = path.relative(root, target).split(path.sep).filter(Boolean);
  const blocked = [".git", "node_modules", ".next", ".config",
    "secrets", "credentials"];

  if (parts.some(part =>
    blocked.includes(part) ||
    /^\.env($|\.)/.test(part) ||
    /supabase-token/i.test(part)
  )) throw new Error("الوصول إلى ملف أو مجلد محمي ممنوع");

  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    try {
      if (fs.lstatSync(current).isSymbolicLink())
        throw new Error("الوصول عبر الروابط الرمزية ممنوع");
    } catch (error) {
      if (error.code === "ENOENT") break;
      throw error;
    }
  }

  return target;
}

function runAllowedCommand(command, payload = {}) {
  if (command === "ATBARA:PING") return "PONG - Termux connected";

  if (command === "ATBARA:STATUS") {
    const r = spawnSync("git", ["status", "--short"], {
      cwd: root, encoding: "utf8", timeout: 10000
    });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(r.stderr || "Git status failed");
    const ignored = spawnSync("git", ["check-ignore", "-v", "packages/engineering/src/trade-takeoff.ts"], { cwd: root, encoding: "utf8", timeout: 10000 });
    const excludes = spawnSync("git", ["config", "--get", "core.excludesfile"], { cwd: root, encoding: "utf8", timeout: 10000 });
    const index = spawnSync("git", ["ls-files", "--error-unmatch", "packages/engineering/src/trade-takeoff.ts"], { cwd: root, encoding: "utf8", timeout: 10000 });
    return (r.stdout || "Working tree clean") + "\nIGNORE: " + (ignored.stdout || ignored.stderr || "not ignored") + "\nGLOBAL EXCLUDES: " + (excludes.stdout || "unset") + "\nINDEX: " + (index.stdout || index.stderr || "not tracked");
  }

  if (command === "ATBARA:DIFF") {
    const status = spawnSync("git", ["status", "--short"], {
      cwd: root, encoding: "utf8", timeout: 10000
    });
    const diff = spawnSync("git", ["diff", "--stat"], {
      cwd: root, encoding: "utf8", timeout: 10000
    });
    if (status.error) throw status.error;
    if (diff.error) throw diff.error;
    if (status.status !== 0 || diff.status !== 0)
      throw new Error(status.stderr || diff.stderr || "Git diff failed");
    return "STATUS:\n" + (status.stdout || "Clean") +
      "\nDIFF SUMMARY:\n" + (diff.stdout || "No tracked changes");
  }

  if (command === "ATBARA:BUILD") {
    const r = spawnSync("pnpm", ["--filter", "web", "build"], {
      cwd: root,
      encoding: "utf8",
      timeout: 180000,
      maxBuffer: 3 * 1024 * 1024
    });
    if (r.error) throw r.error;
    const output = [r.stdout, r.stderr].filter(Boolean).join("\n");
    if (r.status !== 0)
      throw new Error((output || "Build failed").slice(-3500));
    return (output || "Build completed").slice(-3500);
  }


  if (command === "ATBARA:FILE_READ" ||
      command === "ATBARA:FILE_READ_RANGE") {
    const target = safeProjectPath(payload.path);
    if (!fs.existsSync(target) || !fs.statSync(target).isFile())
      throw new Error("الملف غير موجود");

    const content = fs.readFileSync(target, "utf8");
    const offset = command === "ATBARA:FILE_READ_RANGE"
      ? Math.max(0, Number(payload.offset) || 0) : 0;
    const limit = Math.min(7000, Math.max(1,
      Number(payload.limit) || 7000));
    const chunk = content.slice(offset, offset + limit);

    return JSON.stringify({
      path: path.relative(root, target),
      offset,
      nextOffset: offset + chunk.length,
      totalLength: content.length,
      done: offset + chunk.length >= content.length,
      content: chunk
    });
  }

  if (command === "ATBARA:FILE_WRITE") {
    const target = safeProjectPath(payload.path);
    if (typeof payload.content !== "string")
      throw new Error("محتوى الملف غير صالح");
    if (payload.content.length > 50000)
      throw new Error("حجم الملف يتجاوز الحد المسموح");

    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (fs.existsSync(target))
      fs.copyFileSync(target, target + ".bridge-backup");

    fs.writeFileSync(target, payload.content, "utf8");
    return "تم تحديث الملف: " + path.relative(root, target);
  }


  if (command === "ATBARA:FILE_REPLACE") {
    const target = safeProjectPath(payload.path);
    if (!fs.existsSync(target) || !fs.statSync(target).isFile())
      throw new Error("الملف غير موجود");
    if (typeof payload.search !== "string" || !payload.search.length ||
        typeof payload.replace !== "string")
      throw new Error("بيانات الاستبدال غير صالحة");

    const original = fs.readFileSync(target, "utf8");
    const occurrences = original.split(payload.search).length - 1;
    if (occurrences !== 1)
      throw new Error("يجب أن يظهر النص المطلوب مرة واحدة فقط؛ العدد: " + occurrences);

    fs.copyFileSync(target, target + ".bridge-backup");
    fs.writeFileSync(target, original.replace(payload.search, payload.replace), "utf8");
    return "تم الاستبدال الموضعي بنجاح في " + path.relative(root, target);
  }

  if (command === "ATBARA:GIT_UNSTAGE_BACKUPS") {
    const patterns = [
      ":(glob)**/*.bridge-backup",
      ":(glob)**/*.bak",
      ":(glob)**/*.before-*",
      ":(glob)**/*.pre-*",
      ":(glob)**/page.tsx.bridge-backup",
      "apps/web/src/app/projects/[id]/execution/layout.tsx"
    ];
    const reset = spawnSync("git", ["reset", "-q", "HEAD", "--", ...patterns], {
      cwd: root, encoding: "utf8", timeout: 10000
    });
    if (reset.error) throw reset.error;
    if (reset.status !== 0) throw new Error(reset.stderr || "Unstage backups failed");
    const staged = spawnSync("git", ["diff", "--cached", "--stat"], {
      cwd: root, encoding: "utf8", timeout: 10000
    });
    if (staged.error) throw staged.error;
    if (staged.status !== 0) throw new Error(staged.stderr || "Staged diff failed");
    return "CLEAN STAGED SUMMARY:\\n" + (staged.stdout || "No staged changes");
  }

  if (command === "ATBARA:GIT_VERIFY") {
  const run = (args) => spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 30000 });
  const branch = run(["branch", "--show-current"]);
  const head = run(["rev-parse", "HEAD"]);
  const upstream = run(["rev-parse", "origin/main"]);
  const log = run(["log", "-1", "--oneline"]);
  const status = run(["status", "--short"]);
  return "BRANCH: " + (branch.stdout || "").trim() + "\nHEAD: " + (head.stdout || "").trim() + "\nORIGIN_MAIN: " + (upstream.stdout || "").trim() + "\nLATEST_COMMIT: " + (log.stdout || "").trim() + "\nWORKTREE:\n" + (status.stdout || "clean").trim() + "\nPUSH_SYNC: " + (head.stdout.trim() && head.stdout.trim() === upstream.stdout.trim() ? "YES" : "NO");
}

if (command === "ATBARA:GIT_STAGE") {
  const paths = [
    ".gitignore",
    "apps/web/src/app/companies/ai-actions.ts",
    "apps/web/src/app/companies/ai-workspace.tsx",
    "apps/web/src/app/engineering/page.tsx",
    "apps/web/src/app/engineering/engineering-ai-workspace.tsx",
    "apps/web/src/app/engineering/engineering-ai-boq-preview.tsx",
    "apps/web/src/app/engineering/ai-estimate-actions.ts",
    "apps/web/src/lib/ai-providers.ts",
    "apps/web/src/app/finance/actions.ts",
    "apps/web/src/app/finance/page.tsx",
    "apps/web/src/app/projects/[id]/execution/actions.ts",
    "apps/web/src/app/projects/[id]/execution/execution.module.css",
    "scripts/supabase-bridge.js"
  ];
  const add = spawnSync("git", ["add", "--", ...paths], {
    cwd: root, encoding: "utf8", timeout: 20000
  });
  if (add.error) throw add.error;
  if (add.status !== 0) throw new Error(add.stderr || "Git add failed");
  const names = spawnSync("git", ["diff", "--cached", "--name-only"], {
    cwd: root, encoding: "utf8", timeout: 10000
  });
  const stat = spawnSync("git", ["diff", "--cached", "--stat"], {
    cwd: root, encoding: "utf8", timeout: 10000
  });
  const check = spawnSync("git", ["diff", "--cached", "--check"], {
    cwd: root, encoding: "utf8", timeout: 10000
  });
  if (names.error || stat.error || check.error) throw names.error || stat.error || check.error;
  if (names.status !== 0 || stat.status !== 0 || check.status !== 0)
    throw new Error("Staged diff validation failed: " + (check.stderr || check.stdout));
  return "STAGED PATHS:\\n" + (names.stdout || "") + "\\nSTAGED SUMMARY:\\n" + (stat.stdout || "No staged changes");
}

if (command === "ATBARA:GIT_COMMIT_PUSH") {
  const branch = spawnSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" });
  if (branch.status !== 0 || branch.stdout.trim() !== "main") {
    return { success: false, output: "تم إيقاف الرفع: الفرع الحالي ليس main (" + (branch.stdout || "").trim() + ")" };
  }
  const remote = spawnSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" });
  const remoteUrl = (remote.stdout || "").trim().replace(/^.*@/, "git@");
  if (remote.status !== 0 || !/(github\.com[:/]GitHub-099m\/atbara-build-system(?:\.git)?|github\.com\/GitHub-099m\/atbara-build-system(?:\.git)?)/i.test(remoteUrl)) {
    return { success: false, output: "تم إيقاف الرفع: تعذر التحقق من مستودع GitHub المقصود." };
  }
  const addBridge = spawnSync("git", ["add", "--", "scripts/supabase-bridge.js"], { cwd: root, encoding: "utf8" });
  if (addBridge.status !== 0) return { success: false, output: addBridge.stderr || "تعذر تجهيز ملف الجسر." };
  const check = spawnSync("git", ["diff", "--cached", "--check"], { cwd: root, encoding: "utf8" });
  if (check.status !== 0) return { success: false, output: "فشل فحص المسافات والتعارضات:\n" + (check.stdout || "") + (check.stderr || "") };
  const staged = spawnSync("git", ["diff", "--cached", "--stat"], { cwd: root, encoding: "utf8" });
  if (!staged.stdout.trim()) return { success: false, output: "لا توجد تغييرات مجهزة للالتزام." };
  const commit = spawnSync("git", ["commit", "-m", "feat: expand Atbara construction project platform"], { cwd: root, encoding: "utf8", timeout: 120000 });
  if (commit.status !== 0) return { success: false, output: "فشل إنشاء commit:\n" + (commit.stdout || "") + (commit.stderr || "") };
  const push = spawnSync("git", ["push", "origin", "main"], { cwd: root, encoding: "utf8", timeout: 180000 });
  return { success: push.status === 0, output: "COMMIT:\n" + (commit.stdout || "") + (commit.stderr || "") + "\nPUSH:\n" + (push.stdout || "") + (push.stderr || "") };
}

if (command === "ATBARA:GIT_STAGE") {
    const paths = [
      ".gitignore", "package.json", "pnpm-lock.yaml",
      "apps/web/middleware.ts", "apps/web/next-env.d.ts",
      "apps/web/src/app/globals.css", "apps/web/src/app/layout.tsx",
      "apps/web/src/app/page.tsx", "apps/web/src/app/clients-premium.css",
      "apps/web/src/app/projects-premium.css", "apps/web/src/app/clients",
      "apps/web/src/app/companies", "apps/web/src/app/components",
      "apps/web/src/app/engineering", "apps/web/src/app/finance",
      "apps/web/src/app/invitations", "apps/web/src/app/login",
      "apps/web/src/app/projects", "apps/web/src/lib",
      "packages/engineering/src/index.ts", "packages/engineering/src/structural-takeoff.ts", "packages/engineering/src/trade-takeoff.ts", "packages/engineering/src/trade-takeoff.ts", "scripts/supabase-bridge.js"
    ];
    const add = spawnSync("git", ["add", "--verbose", "--", ...paths], {
      cwd: root, encoding: "utf8", timeout: 20000
    });
    if (add.error) throw add.error;
    if (add.status !== 0) throw new Error(add.stderr || "Git add failed");
    const staged = spawnSync("git", ["diff", "--cached", "--stat"], {
      cwd: root, encoding: "utf8", timeout: 10000
    });
    if (staged.error) throw staged.error;
    if (staged.status !== 0) throw new Error(staged.stderr || "Staged diff failed");
    return "STAGED FILES:\\n" + (staged.stdout || "No staged changes");
  }

  throw new Error("Command not allowed");
}

async function poll() {
  try {
    const data = await request({ action: "claim" });
    if (!data.command) {
      console.log("لا توجد أوامر جديدة.");
      return;
    }

    console.log("أمر جديد:", data.command.command);
    let status = "completed";
    let result;

    try {
      result = runAllowedCommand(data.command.command, data.command.payload || {});
    } catch (error) {
      status = "failed";
      result = String(error.message || error).slice(0, 3500);
    }

    await request({
      action: "complete",
      id: data.command.id,
      status,
      result: String(result).slice(0, 9000)
    });

    console.log("تم إرسال النتيجة:", status);
  } catch (error) {
    console.error("تعذر الاتصال:", error.message);
  }
}

async function main() {
  console.log("Atbara Supabase Bridge يعمل.");
  if (process.argv.includes("--once")) {
    await poll();
    return;
  }
  await poll();
  setInterval(poll, 5000);
}

main();
