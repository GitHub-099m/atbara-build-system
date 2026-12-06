export type StructuralTakeoffInput = {
  wastePercent: number;
  foundations: { count: number; lengthM: number; widthM: number; thicknessM: number }[];
  columns: { count: number; widthM: number; depthM: number; heightM: number }[];
  beams: { count: number; widthM: number; depthM: number; lengthM: number }[];
  slabs: { count: number; areaM2: number; thicknessM: number }[];
  reinforcement: { diameterMm: number; totalLengthM: number }[];
};

export type StructuralBoqLine = {
  code: string;
  description: string;
  unit: string;
  quantity: number;
  formula: string;
  basis: string;
};

const MAX = Number.MAX_SAFE_INTEGER;

const valid = (value: number, label: string, allowZero = false) => {
  if (!Number.isFinite(value) || Math.abs(value) > MAX || (allowZero ? value < 0 : value <= 0)) {
    throw new Error(label + (allowZero ? " يجب أن تكون قيمة غير سالبة وضمن النطاق الآمن" : " يجب أن تكون أكبر من صفر وضمن النطاق الآمن"));
  }
};

const countValid = (value: number, label: string) => {
  valid(value, label);
  if (!Number.isInteger(value)) throw new Error(label + " يجب أن يكون عدداً صحيحاً");
};

const multiply = (...values: number[]) => {
  let result = 1;
  for (const value of values) {
    result *= value;
    if (!Number.isFinite(result) || result > MAX) {
      throw new Error("نتيجة الحصر تجاوزت النطاق الحسابي الآمن؛ راجع الأبعاد والأعداد.");
    }
  }
  return result;
};

const add = (left: number, right: number) => {
  const result = left + right;
  if (!Number.isFinite(result) || result > MAX) {
    throw new Error("إجمالي الحصر تجاوز النطاق الحسابي الآمن؛ راجع المدخلات.");
  }
  return result;
};

const round = (value: number) => {
  if (!Number.isFinite(value) || value < 0 || value > MAX) {
    throw new Error("تعذر تقريب كمية الحصر ضمن النطاق الحسابي الآمن.");
  }
  const result = Math.round((value + Number.EPSILON) * 1000) / 1000;
  if (!Number.isFinite(result) || result > MAX) {
    throw new Error("نتيجة التقريب تجاوزت النطاق الحسابي الآمن.");
  }
  return result;
};

/**
 * Geometry-based quantity takeoff only. This does not design structural members
 * or determine reinforcement. Reinforcement is calculated only from a user-supplied
 * bar schedule/total length using nominal unit mass d²/162 kg/m.
 */
export function calculateStructuralTakeoff(input: StructuralTakeoffInput) {
  valid(input.wastePercent, "نسبة الهالك", true);
  if (input.wastePercent > 100) throw new Error("نسبة الهالك يجب ألا تتجاوز 100%");

  const lines: StructuralBoqLine[] = [];
  let concrete = 0;
  let formwork = 0;
  let steelKg = 0;

  input.foundations.forEach((x, i) => {
    countValid(x.count, "عدد القواعد");
    valid(x.lengthM, "طول القاعدة");
    valid(x.widthM, "عرض القاعدة");
    valid(x.thicknessM, "سمك القاعدة");
    const volume = multiply(x.count, x.lengthM, x.widthM, x.thicknessM);
    const shutter = multiply(x.count, 2, add(x.lengthM, x.widthM), x.thicknessM);
    concrete = add(concrete, volume);
    formwork = add(formwork, shutter);
    lines.push({ code: "FND-" + (i + 1), description: "خرسانة القواعد المسلحة " + (i + 1), unit: "م³", quantity: volume, formula: "العدد × الطول × العرض × السمك", basis: "أبعاد هندسية مدخلة؛ لا تشمل خرسانة النظافة أو الزيادات" });
    lines.push({ code: "FND-FW-" + (i + 1), description: "شدات جوانب القواعد " + (i + 1), unit: "م²", quantity: shutter, formula: "العدد × 2 × (الطول + العرض) × السمك", basis: "جوانب القاعدة فقط؛ يفترض الصب على منسوب مستوٍ" });
  });

  input.columns.forEach((x, i) => {
    countValid(x.count, "عدد الأعمدة");
    valid(x.widthM, "عرض العمود");
    valid(x.depthM, "عمق العمود");
    valid(x.heightM, "ارتفاع العمود");
    const volume = multiply(x.count, x.widthM, x.depthM, x.heightM);
    const shutter = multiply(x.count, 2, add(x.widthM, x.depthM), x.heightM);
    concrete = add(concrete, volume);
    formwork = add(formwork, shutter);
    lines.push({ code: "COL-" + (i + 1), description: "خرسانة الأعمدة " + (i + 1), unit: "م³", quantity: volume, formula: "العدد × العرض × العمق × الارتفاع", basis: "أبعاد صافية مدخلة؛ راجع التداخل مع الكمرات والبلاطات" });
    lines.push({ code: "COL-FW-" + (i + 1), description: "شدات الأعمدة " + (i + 1), unit: "م²", quantity: shutter, formula: "العدد × 2 × (العرض + العمق) × الارتفاع", basis: "الأوجه الأربعة؛ تخصم مناطق التداخل ميدانياً عند اللزوم" });
  });

  input.beams.forEach((x, i) => {
    countValid(x.count, "عدد الكمرات");
    valid(x.widthM, "عرض الكمرة");
    valid(x.depthM, "عمق الكمرة");
    valid(x.lengthM, "طول الكمرة");
    const volume = multiply(x.count, x.widthM, x.depthM, x.lengthM);
    const shutter = multiply(x.count, add(multiply(2, x.depthM), x.widthM), x.lengthM);
    concrete = add(concrete, volume);
    formwork = add(formwork, shutter);
    lines.push({ code: "BM-" + (i + 1), description: "خرسانة الكمرات " + (i + 1), unit: "م³", quantity: volume, formula: "العدد × العرض × العمق × الطول", basis: "حجم هندسي إجمالي؛ يجب معالجة تقاطع الكمرة مع البلاطة/العمود لتجنب الازدواج" });
    lines.push({ code: "BM-FW-" + (i + 1), description: "شدات الكمرات " + (i + 1), unit: "م²", quantity: shutter, formula: "العدد × (2 × العمق + العرض) × الطول", basis: "جانبان وقاع الكمرة؛ لا يشمل الشدة العلوية" });
  });

  input.slabs.forEach((x, i) => {
    countValid(x.count, "عدد البلاطات");
    valid(x.areaM2, "مساحة البلاطة");
    valid(x.thicknessM, "سمك البلاطة");
    const volume = multiply(x.count, x.areaM2, x.thicknessM);
    const shutter = multiply(x.count, x.areaM2);
    concrete = add(concrete, volume);
    formwork = add(formwork, shutter);
    lines.push({ code: "SLB-" + (i + 1), description: "خرسانة البلاطات " + (i + 1), unit: "م³", quantity: volume, formula: "العدد × المساحة × السمك", basis: "لا تخصم الفتحات ولا تخصم أحجام الكمرات المتداخلة تلقائياً" });
    lines.push({ code: "SLB-FW-" + (i + 1), description: "شدة أسفل البلاطات " + (i + 1), unit: "م²", quantity: shutter, formula: "العدد × المساحة", basis: "مساحة الإسقاط الأفقي؛ لا تشمل جوانب الحواف" });
  });

  input.reinforcement.forEach((x, i) => {
    valid(x.diameterMm, "قطر السيخ");
    valid(x.totalLengthM, "إجمالي أطوال الحديد");
    const unitMass = multiply(x.diameterMm, x.diameterMm) / 162;
    const mass = multiply(x.totalLengthM, unitMass);
    steelKg = add(steelKg, mass);
    lines.push({ code: "REB-" + (i + 1), description: "حديد تسليح قطر " + x.diameterMm + " مم", unit: "كجم", quantity: mass, formula: "إجمالي الطول × (القطر² ÷ 162)", basis: "وزن اسمي تقريبي؛ الطول الكلي يجب أن يأتي من جدول تسليح معتمد" });
  });

  const factor = 1 + input.wastePercent / 100;
  const totals = {
    concreteM3: round(multiply(concrete, factor)),
    formworkM2: round(multiply(formwork, factor)),
    reinforcementKg: round(multiply(steelKg, factor)),
    wastePercent: input.wastePercent,
  };

  return {
    lines: lines.map(line => ({ ...line, quantity: round(multiply(line.quantity, factor)) })),
    totals,
    disclaimer: "حصر هندسي للأبعاد المدخلة فقط. لا يصمم العناصر ولا يحدد التسليح أو الأحمال أو الأبعاد الآمنة. يجب مراجعة المخططات والكود المعتمد واعتماد مهندس إنشائي. قد يحدث ازدواج عند تقاطعات العناصر؛ راجع أسس القياس قبل الاعتماد.",
    references: [
      { code: "BS 8888 / ISO 80000", title: "مبادئ الوحدات والقياس والتوثيق؛ لا تحدد أبعاد التصميم." },
      { code: "ACI 318", title: "مرجع تصميم الخرسانة المسلحة؛ لا تُستنتج منه أبعاد العناصر أو التسليح من هذه الحاسبة." },
    ],
  };
}
