"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "forgot" | "reset";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function initializeRecovery() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const recoveryRequested =
        params.get("mode") === "reset" ||
        window.location.hash.includes("type=recovery");

      if (!recoveryRequested && !code) return;

      setLoading(true);
      try {
        const supabase = createClient();

        // PKCE recovery links return ?code=... and must be exchanged before updateUser.
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          params.delete("code");
          const query = params.toString();
          window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
        }

        // Hash-based implicit links are detected by the Supabase browser client.
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !data.session) {
          throw sessionError ?? new Error("Recovery session is missing");
        }

        if (active) {
          setMode("reset");
          setMessage("تم التحقق من رابط الاستعادة. أدخل كلمة المرور الجديدة.");
          setError("");
        }
      } catch {
        if (active) {
          setMode("reset");
          setMessage("");
          setError("تعذر التحقق من رابط الاستعادة. اطلب رابطاً جديداً وافتحه مباشرة في هذا المتصفح.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void initializeRecovery();
    return () => { active = false; };
  }, []);

  function changeMode(next: Mode) {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
    setConfirm("");
  }

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError("تعذر تسجيل الدخول. تحقق من البريد الإلكتروني وكلمة المرور.");
        return;
      }
      router.replace("/projects");
      router.refresh();
    } catch {
      setError("حدث خطأ أثناء الاتصال. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  async function sendRecovery(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/login?mode=reset",
      });
      if (error) {
        setError("تعذر إرسال رسالة الاستعادة. تحقق من إعدادات البريد أو حاول لاحقاً.");
      } else {
        setMessage("إذا كان البريد مسجلاً، ستصلك رسالة برابط آمن لإعادة تعيين كلمة المرور. افحص الوارد والرسائل غير المرغوب فيها.");
      }
    } catch {
      setError("حدث خطأ في الاتصال. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  async function saveNewPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (password.length < 8) {
      setError("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
      return;
    }
    if (password !== confirm) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        setError("جلسة الاستعادة غير صالحة أو انتهت. اطلب رابط استعادة جديداً وافتحه في هذا المتصفح.");
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setError("تعذر تحديث كلمة المرور. قد يكون رابط الاستعادة منتهياً؛ اطلب رابطاً جديداً.");
        return;
      }
      setMessage("تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.");
      setPassword("");
      setConfirm("");
      window.history.replaceState({}, "", "/login");
      setMode("login");
    } catch {
      setError("تعذر تحديث كلمة المرور. افتح رابط الاستعادة من جديد وحاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: 13, margin: "8px 0 18px", boxSizing: "border-box",
    border: "1px solid #dce5df", borderRadius: 8, fontSize: 16, background: "#fff",
  };
  const buttonStyle: React.CSSProperties = {
    width: "100%", padding: 14, background: "#176b50", color: "white", border: 0,
    borderRadius: 8, fontSize: 16, fontWeight: 700, cursor: "pointer",
  };

  return (
    <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f3f7f5", padding: 20, fontFamily: "Arial, sans-serif" }}>
      <section style={{ width: "100%", maxWidth: 440, background: "white", padding: 28, borderRadius: 18, boxShadow: "0 4px 24px #1231" }}>
        <h1 style={{ color: "#176b50", textAlign: "center", fontSize: 23 }}>ATBARA BUILD SYSTEM</h1>
        <h2 style={{ textAlign: "center", color: "#183c30" }}>
          {mode === "login" ? "تسجيل الدخول" : mode === "forgot" ? "استعادة كلمة المرور" : "تعيين كلمة مرور جديدة"}
        </h2>
        <p style={{ textAlign: "center", color: "#66736c", lineHeight: 1.8 }}>
          {mode === "login" ? "منصة إدارة مشاريع البناء" : mode === "forgot" ? "أدخل بريدك الإلكتروني لنرسل رابط الاستعادة." : "اختر كلمة مرور جديدة لحماية حسابك."}
        </p>

        {mode === "login" && (
          <form onSubmit={handleLogin}>
            <label htmlFor="login-email">البريد الإلكتروني</label>
            <input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="example@email.com" style={inputStyle} />
            <label htmlFor="login-password">كلمة المرور</label>
            <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="أدخل كلمة المرور" style={inputStyle} />
            <div style={{ textAlign: "left", margin: "0 0 18px" }}>
              <button type="button" onClick={() => changeMode("forgot")} style={{ border: 0, background: "transparent", color: "#176b50", cursor: "pointer" }}>نسيت كلمة المرور؟</button>
            </div>
            <button type="submit" disabled={loading} style={buttonStyle}>{loading ? "جارٍ تسجيل الدخول..." : "دخول"}</button>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={sendRecovery}>
            <label htmlFor="recovery-email">البريد الإلكتروني المرتبط بالحساب</label>
            <input id="recovery-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="example@email.com" style={inputStyle} />
            <button type="submit" disabled={loading} style={buttonStyle}>{loading ? "جارٍ إرسال الرابط..." : "إرسال رابط الاستعادة"}</button>
            <button type="button" onClick={() => changeMode("login")} style={{ ...buttonStyle, marginTop: 12, background: "#edf4ef", color: "#176b50" }}>العودة لتسجيل الدخول</button>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={saveNewPassword}>
            <label htmlFor="new-password">كلمة المرور الجديدة</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required style={inputStyle} />
            <label htmlFor="confirm-password">تأكيد كلمة المرور</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} required style={inputStyle} />
            <button type="submit" disabled={loading} style={buttonStyle}>{loading ? "جارٍ التحقق والحفظ..." : "حفظ كلمة المرور الجديدة"}</button>
          </form>
        )}

        {message && <p role="status" style={{ color: "#176b50", background: "#edf7f0", padding: 12, borderRadius: 8, lineHeight: 1.8 }}>{message}</p>}
        {error && <p role="alert" style={{ color: "#b42318", background: "#fff1f0", padding: 12, borderRadius: 8, lineHeight: 1.8 }}>{error}</p>}
      </section>
    </main>
  );
}
