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

const valid = (value: number, label: string, allowZero = false) => {
  if (!Number.isFinite(value) || (allowZero ? value < 0 : value <= 0)) {
    throw new Error(label + (allowZero ? " لا يمكن أن يكون سالباً" : " يجب أن يكون أكبر من صفر"));
  }
};

const round = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;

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

  input.foundations.forEach((x, i) => {
    valid(x.count, "عدد القواعد"); valid(x.lengthM, "طول القاعدة"); valid(x.widthM, "عرض القاعدة"); valid(x.thicknessM, "سمك القاعدة");
    const volume = x.count * x.lengthM * x.widthM * x.thicknessM;
    const shutter = x.count * 2 * (x.lengthM + x.widthM) * x.thicknessM;
    concrete += volume; formwork += shutter;
    lines.push({ code: "FND-" + (i + 1), description: "خرسانة القواعد المسلحة " + (i + 1), unit: "م³", quantity: round(volume), formula: "العدد × الطول × العرض × السمك", basis: "أبعاد هندسية مدخلة؛ لا تشمل خرسانة النظافة أو الزيادات" });
    lines.push({ code: "FND-FW-" + (i + 1), description: "شدات جوانب القواعد " + (i + 1), unit: "م²", quantity: round(shutter), formula: "العدد × 2 × (الطول + العرض) × السمك", basis: "جوانب القاعدة فقط؛ يفترض الصب على منسوب مستوٍ" });
  });
  input.columns.forEach((x, i) => {
    valid(x.count, "عدد الأعمدة"); valid(x.widthM, "عرض العمود"); valid(x.depthM, "عمق العمود"); valid(x.heightM, "ارتفاع العمود");
    const volume = x.count * x.widthM * x.depthM * x.heightM;
    const shutter = x.count * 2 * (x.widthM + x.depthM) * x.heightM;
    concrete += volume; formwork += shutter;
    lines.push({ code: "COL-" + (i + 1), description: "خرسانة الأعمدة " + (i + 1), unit: "م³", quantity: round(volume), formula: "العدد × العرض × العمق × الارتفاع", basis: "أبعاد صافية مدخلة؛ راجع التداخل مع الكمرات والبلاطات" });
    lines.push({ code: "COL-FW-" + (i + 1), description: "شدات الأعمدة " + (i + 1), unit: "م²", quantity: round(shutter), formula: "العدد × 2 × (العرض + العمق) × الارتفاع", basis: "الأوجه الأربعة؛ تخصم مناطق التداخل ميدانياً عند اللزوم" });
  });
  input.beams.forEach((x, i) => {
    valid(x.count, "عدد الكمرات"); valid(x.widthM, "عرض الكمرة"); valid(x.depthM, "عمق الكمرة"); valid(x.lengthM, "طول الكمرة");
    const volume = x.count * x.widthM * x.depthM * x.lengthM;
    const shutter = x.count * (2 * x.depthM + x.widthM) * x.lengthM;
    concrete += volume; formwork += shutter;
    lines.push({ code: "BM-" + (i + 1), description: "خرسانة الكمرات " + (i + 1), unit: "م³", quantity: round(volume), formula: "العدد × العرض × العمق × الطول", basis: "حجم هندسي إجمالي؛ يجب معالجة تقاطع الكمرة مع البلاطة/العمود لتجنب الازدواج" });
    lines.push({ code: "BM-FW-" + (i + 1), description: "شدات الكمرات " + (i + 1), unit: "م²", quantity: round(shutter), formula: "العدد × (2 × العمق + العرض) × الطول", basis: "جانبان وقاع الكمرة؛ لا يشمل الشدة العلوية" });
  });
  input.slabs.forEach((x, i) => {
    valid(x.count, "عدد البلاطات"); valid(x.areaM2, "مساحة البلاطة"); valid(x.thicknessM, "سمك البلاطة");
    const volume = x.count * x.areaM2 * x.thicknessM;
    const shutter = x.count * x.areaM2;
    concrete += volume; formwork += shutter;
    lines.push({ code: "SLB-" + (i + 1), description: "خرسانة البلاطات " + (i + 1), unit: "م³", quantity: round(volume), formula: "العدد × المساحة × السمك", basis: "لا تخصم الفتحات ولا تخصم أحجام الكمرات المتداخلة تلقائياً" });
    lines.push({ code: "SLB-FW-" + (i + 1), description: "شدة أسفل البلاطات " + (i + 1), unit: "م²", quantity: round(shutter), formula: "العدد × المساحة", basis: "مساحة الإسقاط الأفقي؛ لا تشمل جوانب الحواف" });
  });
  let steelKg = 0;
  input.reinforcement.forEach((x, i) => {
    valid(x.diameterMm, "قطر السيخ"); valid(x.totalLengthM, "إجمالي أطوال الحديد");
    const unitMass = (x.diameterMm * x.diameterMm) / 162;
    const mass = x.totalLengthM * unitMass;
    steelKg += mass;
    lines.push({ code: "REB-" + (i + 1), description: "حديد تسليح قطر " + x.diameterMm + " مم", unit: "كجم", quantity: round(mass), formula: "إجمالي الطول × (القطر² ÷ 162)", basis: "وزن اسمي تقريبي؛ الطول الكلي يجب أن يأتي من جدول تسليح معتمد" });
  });
  const factor = 1 + input.wastePercent / 100;
  const totals = {
    concreteM3: round(concrete * factor),
    formworkM2: round(formwork * factor),
    reinforcementKg: round(steelKg * factor),
    wastePercent: input.wastePercent,
  };
  return {
    lines: lines.map(line => ({ ...line, quantity: round(line.quantity * factor) })),
    totals,
    disclaimer: "حصر هندسي هندسي للأبعاد المدخلة فقط. لا يصمم العناصر ولا يحدد التسليح أو الأحمال أو الأبعاد الآمنة. يجب مراجعة المخططات والكود المعتمد واعتماد مهندس إنشائي. قد يحدث ازدواج عند تقاطعات العناصر؛ راجع أسس القياس قبل الاعتماد.",
    references: [
      { code: "BS 8888 / ISO 80000", title: "مبادئ الوحدات والقياس والتوثيق؛ لا تحدد أبعاد التصميم." },
      { code: "ACI 318", title: "مرجع تصميم الخرسانة المسلحة؛ لا تُستنتج منه أبعاد العناصر أو التسليح من هذه الحاسبة." },
    ],
  };
}
