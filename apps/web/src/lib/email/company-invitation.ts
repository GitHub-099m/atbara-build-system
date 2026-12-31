type InvitationEmailInput = {
  to: string;
  companyName: string;
  roleName: string;
  inviteUrl: string;
};

export async function sendCompanyInvitationEmail(input: InvitationEmailInput): Promise<"sent" | "not_configured" | "failed"> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) return "not_configured";

  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] || char);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: `دعوة للانضمام إلى ${input.companyName} – منصة عطبرة`,
        html: `<!doctype html><html lang="ar" dir="rtl"><body style="font-family:Arial,sans-serif;background:#f5f7fa;padding:24px;color:#172033"><main style="max-width:560px;margin:auto;background:#fff;border-radius:14px;padding:28px"><h2>دعوة للانضمام إلى فريق العمل</h2><p>تمت دعوتك للانضمام إلى <strong>${escapeHtml(input.companyName)}</strong> عبر منصة ATBARA BUILD SYSTEM.</p><p>الدور: <strong>${escapeHtml(input.roleName)}</strong></p><p style="margin:28px 0"><a href="${escapeHtml(input.inviteUrl)}" style="background:#176b58;color:#fff;padding:13px 22px;border-radius:8px;text-decoration:none">قبول الدعوة والانضمام</a></p><p>الرابط صالح لمدة 7 أيام، ويجب الدخول باستخدام البريد الإلكتروني الذي استلم هذه الدعوة.</p><p style="font-size:12px;color:#687386">إذا لم تكن تتوقع هذه الدعوة، يمكنك تجاهل الرسالة.</p></main></body></html>`,
      }),
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
