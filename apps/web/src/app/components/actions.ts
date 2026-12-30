"use server";

import { runAiProvider } from "@/lib/ai-providers";

function geminiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error("مفتاح Gemini غير مضبوط في إعدادات الخادم.");
  return key;
}

function designPrompt(formData: FormData) {
  const room = String(formData.get("room") || "فراغ داخلي").slice(0, 40);
  const width = Number(formData.get("width"));
  const depth = Number(formData.get("depth"));
  const tone = String(formData.get("tone") || "ألوان طبيعية").slice(0, 40);
  const furniture = String(formData.get("furniture") || "").slice(0, 300);
  const brief = String(formData.get("brief") || "").trim().slice(0, 1800);

  if (!brief || brief.length < 10) throw new Error("اكتب وصفاً واضحاً للتصميم (10 أحرف على الأقل).");
  if (!Number.isFinite(width) || !Number.isFinite(depth) || width < 1 || depth < 1 || width > 30 || depth > 30) {
    throw new Error("تحقق من الأبعاد؛ يجب أن تكون بين متر و30 متراً.");
  }

  return [
    "Create one photorealistic architectural interior design image, not text, not a collage, not a wireframe.",
    "Show a coherent, professionally staged " + room + " interior for a Sudanese residential project.",
    "Room dimensions are " + width + " by " + depth + " meters. Keep furniture scale plausible and circulation usable.",
    "Wall palette: " + tone + ". Required furniture: " + furniture + ".",
    "Design brief: " + brief,
    "Use warm natural daylight, realistic materials, accurate perspective, refined contemporary African/Sudanese design sensibility.",
    "No labels, no captions, no watermarks, no written text. Single wide 4:3 interior visualization."
  ].join("\n");
}

function extractGeneratedImage(body: any): { data: string; mime: string } | null {
  if (typeof body?.output_image?.data === "string" && body.output_image.data.length > 1000) {
    return {
      data: body.output_image.data,
      mime: typeof body.output_image.mime_type === "string" && body.output_image.mime_type.startsWith("image/")
        ? body.output_image.mime_type : "image/png"
    };
  }
  for (const step of Array.isArray(body?.steps) ? body.steps : []) {
    if (step?.type && step.type !== "model_output") continue;
    for (const part of Array.isArray(step?.content) ? step.content : []) {
      if (part?.type && part.type !== "image") continue;
      const data = part?.data || part?.inline_data?.data;
      const mime = part?.mime_type || part?.inline_data?.mime_type || "image/png";
      if (typeof data === "string" && data.length > 1000 && typeof mime === "string" && mime.startsWith("image/")) return { data, mime };
    }
  }
  return null;
}

export async function generateDesignImage(formData: FormData): Promise<{ ok: boolean; message: string; image?: string; model?: string }> {
  let prompt: string;
  try {
    prompt = designPrompt(formData);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "بيانات التصميم غير مكتملة." };
  }

  const model = "gemini-3.1-flash-image";
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": geminiKey(), "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        input: [{ type: "text", text: prompt }],
        response_format: { type: "image", mime_type: "image/png", aspect_ratio: "4:3", image_size: "1K" }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(180000)
    });

    const body = await response.json() as any;
    if (!response.ok) {
      const detail = String(body?.error?.message || body?.message || "تعذر الاتصال بمولد الصور.").slice(0, 350);
      if (response.status === 429 || response.status === 503) return { ok: false, message: "مولّد الصور مزدحم حالياً أو لا تتوفر حصة كافية لهذا المفتاح. تحقق من حدود Gemini ثم أعد المحاولة." };
      if (response.status === 401 || response.status === 403) return { ok: false, message: "مفتاح Gemini لا يملك صلاحية استخدام نموذج الصور." };
      return { ok: false, message: "تعذر توليد الصورة (" + response.status + "): " + detail };
    }

    const generated = extractGeneratedImage(body);
    if (!generated) {
      const status = String(body?.status || "").toLowerCase();
      return { ok: false, message: status === "in_progress" ? "Gemini ما زال يعالج طلب الصورة؛ لم تصل الصورة النهائية بعد." : "اكتمل رد Gemini دون صورة. راجع صلاحية نموذج الصور لهذا المفتاح وحاول مجدداً." };
    }
    if (generated.data.length > 20000000) return { ok: false, message: "الصورة الناتجة أكبر من الحد الآمن للعرض حالياً." };

    return {
      ok: true,
      message: "تم توليد صورة التصميم بنجاح. هذا تصور بصري أولي وليس مخططاً تنفيذياً.",
      image: "data:" + generated.mime + ";base64," + generated.data,
      model: body?.model || model
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { ok: false, message: /Timeout|timed out|aborted/i.test(message) ? "استغرق توليد الصورة وقتاً أطول من المتوقع. أعد المحاولة بعد قليل." : "تعذر الوصول إلى مولّد الصور: " + message.slice(0, 180) };
  }
}

export async function generateDesignConcept(formData: FormData): Promise<{ ok: boolean; message: string; concept?: string; model?: string }> {
  let prompt: string;
  try {
    prompt = designPrompt(formData);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "بيانات التصميم غير مكتملة." };
  }
  try {
    const result = await runAiProvider("gemini", "اكتب تصوراً تصميمياً عربياً موجزاً وفق الطلب التالي، ولا تدّع أنه صورة أو مخطط تنفيذي:\n" + prompt);
    return { ok: true, message: "تم إعداد وصف التصميم.", concept: result.text, model: result.model };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "";
    const busy = /429|503|502|504|high demand|مزدحم|مشغول|تجاوز حد الطلبات/i.test(detail);
    return { ok: false, message: busy ? "خدمة النص مزدحمة حالياً؛ أعد المحاولة بعد قليل." : detail.replace(/^Gemini:\\s*/, "") || "تعذر إعداد وصف التصميم." };
  }
}
