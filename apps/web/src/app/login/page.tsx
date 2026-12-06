"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setError(error.message);
        setLoading(false);
        return;
      }

      router.replace("/projects");
      router.refresh();
    } catch {
      setError("حدث خطأ أثناء الاتصال. حاول مرة أخرى.");
      setLoading(false);
    }
  }

  return (
    <main dir="rtl" style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      background: "#f3f7f5",
      padding: 20,
      fontFamily: "Arial"
    }}>
      <section style={{
        width: "100%",
        maxWidth: 420,
        background: "white",
        padding: 28,
        borderRadius: 16,
        boxShadow: "0 4px 20px #0001"
      }}>
        <h1 style={{ color: "#176b50", textAlign: "center" }}>
          ATBARA BUILD SYSTEM
        </h1>

        <h2 style={{ textAlign: "center" }}>تسجيل الدخول</h2>

        <p style={{ textAlign: "center", color: "#666" }}>
          منصة إدارة مشاريع البناء
        </p>

        <form onSubmit={handleLogin}>
          <label>البريد الإلكتروني</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="example@email.com"
            style={{
              width: "100%",
              padding: 13,
              margin: "8px 0 18px",
              boxSizing: "border-box"
            }}
          />

          <label>كلمة المرور</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="أدخل كلمة المرور"
            style={{
              width: "100%",
              padding: 13,
              margin: "8px 0 18px",
              boxSizing: "border-box"
            }}
          />

          {error && (
            <p style={{ color: "red" }}>{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: 14,
              background: "#176b50",
              color: "white",
              border: 0,
              borderRadius: 8,
              fontSize: 16
            }}
          >
            {loading ? "جارٍ تسجيل الدخول..." : "دخول"}
          </button>
        </form>
      </section>
    </main>
  );
}
