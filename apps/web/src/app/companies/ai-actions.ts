"use server";

import { createClient } from "@/lib/supabase/server";
import { runAiProvider, type AiProvider } from "@/lib/ai-providers";

export type AiActionState = {
  ok: boolean;
  message: string;
  provider?: string;
  model?: string;
  text?: string;
};

const AI_ALLOWED_ROLES = ["owner", "admin", "manager", "engineer", "supervisor"];

export async function askCompanyAi(
  _previous: AiActionState,
  formData: FormData,
): Promise<AiActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "سجّل الدخول أولاً." };

  const companyId = String(formData.get("company_id") || "");
  const prompt = String(formData.get("prompt") || "").trim();
  const requestedProvider = String(formData.get("provider") || "openai");

  if (!/^[0-9a-f-]{36}$/i.test(companyId)) {
    return { ok: false, message: "الشركة المحددة غير صالحة." };
  }
  if (!prompt || prompt.length > 4000) {
    return { ok: false, message: "اكتب طلباً من 1 إلى 4000 حرف." };
  }
  if (requestedProvider !== "openai" && requestedProvider !== "anthropic") {
    return { ok: false, message: "مزود الذكاء الاصطناعي غير صالح." };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("company_members")
    .select("role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    return { ok: false, message: "لا تملك صلاحية استخدام مساعد هذه الشركة." };
  }
  if (!AI_ALLOWED_ROLES.includes(membership.role)) {
    return { ok: false, message: "هذا الدور لا يملك صلاحية استخدام مساعد الذكاء الاصطناعي." };
  }

  // The database function checks membership again and reserves a request
  // atomically, enforcing a limit of 15 requests per user/company per hour.
  const { data: usageId, error: usageError } = await supabase.rpc(
    "start_company_ai_usage",
    { p_company_id: companyId, p_provider: requestedProvider },
  );

  if (usageError || !usageId) {
    const limited = usageError?.message.includes("AI_RATE_LIMIT");
    return {
      ok: false,
      message: limited
        ? "وصلت إلى حد الاستخدام: 15 طلباً لكل ساعة لهذه الشركة. حاول لاحقاً."
        : "تعذر بدء طلب المساعد بأمان. حاول مرة أخرى.",
    };
  }

  try {
    const result = await runAiProvider(requestedProvider as AiProvider, prompt);

    const { error: finishError } = await supabase
      .from("ai_usage_events")
      .update({
        status: "succeeded",
        model: result.model,
        completed_at: new Date().toISOString(),
      })
      .eq("id", usageId);

    if (finishError) {
      console.error("تعذر إكمال سجل استخدام مساعد الشركة:", finishError.message);
    }

    return {
      ok: true,
      message: "اكتملت الاستجابة. راجعها قبل اعتماد أي إجراء.",
      provider: result.provider,
      model: result.model,
      text: result.text,
    };
  } catch (error) {
    const { error: finishError } = await supabase
      .from("ai_usage_events")
      .update({
        status: "failed",
        completed_at: new Date().toISOString(),
      })
      .eq("id", usageId);

    if (finishError) {
      console.error("تعذر إغلاق سجل طلب المساعد الفاشل:", finishError.message);
    }

    const message = error instanceof Error
      ? error.message
      : "تعذر الاتصال بمزود الذكاء الاصطناعي.";
    return { ok: false, message: message.slice(0, 500) };
  }
}
