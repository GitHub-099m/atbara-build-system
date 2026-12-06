export * from "./structural-takeoff";
export * from "./trade-takeoff";

export type QuickEstimateInput = {
  builtAreaM2: number;
  floors: number;
  rates: {
    concreteM3PerM2: number;
    cementTonPerM2: number;
    blockUnitsPerM2: number;
  };
  prices: {
    concreteM3: number;
    cementTon: number;
    blockUnit: number;
  };
  wastePercent: number;
};

export type QuickEstimateResult = {
  quantities: { concreteM3: number; cementTons: number; blockUnits: number };
  costs: { concrete: number; cement: number; blocks: number; total: number };
  assumptions: string[];
};

function positiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} يجب أن يكون رقماً أكبر من صفر`);
}

/**
 * تقدير سريع تجريبي. لا يمثل حصرًا إنشائيًا ولا يُستخدم للشراء أو التنفيذ.
 * المساحة المدخلة هي إجمالي مساحة البناء لجميع الطوابق.
 */
export function quickEstimate(input: QuickEstimateInput): QuickEstimateResult {
  positiveFinite(input.builtAreaM2, "مساحة البناء");
  positiveFinite(input.floors, "عدد الطوابق");
  if (!Number.isInteger(input.floors)) throw new Error("عدد الطوابق يجب أن يكون عدداً صحيحاً");
  for (const [key, value] of Object.entries(input.rates)) positiveFinite(value, `معدل ${key}`);
  for (const [key, value] of Object.entries(input.prices)) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`سعر ${key} غير صالح`);
  }
  if (!Number.isFinite(input.wastePercent) || input.wastePercent < 0 || input.wastePercent > 100) {
    throw new Error("نسبة الهالك يجب أن تكون بين 0 و100");
  }

  const factor = 1 + input.wastePercent / 100;
  const quantities = {
    concreteM3: input.builtAreaM2 * input.rates.concreteM3PerM2 * factor,
    cementTons: input.builtAreaM2 * input.rates.cementTonPerM2 * factor,
    blockUnits: Math.ceil(input.builtAreaM2 * input.rates.blockUnitsPerM2 * factor),
  };
  const costs = {
    concrete: quantities.concreteM3 * input.prices.concreteM3,
    cement: quantities.cementTons * input.prices.cementTon,
    blocks: quantities.blockUnits * input.prices.blockUnit,
    total: 0,
  };
  costs.total = costs.concrete + costs.cement + costs.blocks;

  return {
    quantities,
    costs,
    assumptions: [
      "المساحة المدخلة هي إجمالي مساحة جميع الطوابق.",
      "المعدلات افتراضية توضيحية ويجب استبدالها ببيانات المشروع.",
      "النتيجة لا تشمل كل بنود المشروع أو النقل أو العمالة أو المعدات.",
    ],
  };
}

export type BoqLineInput = {
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  wastePercent?: number;
};

export type BoqLineResult = BoqLineInput & {
  netQuantity: number;
  total: number;
};

export function priceBoqLine(line: BoqLineInput): BoqLineResult {
  if (!line.description.trim()) throw new Error("وصف البند مطلوب");
  if (!line.unit.trim()) throw new Error("وحدة القياس مطلوبة");
  if (!Number.isFinite(line.quantity) || line.quantity < 0) throw new Error("الكمية غير صالحة");
  if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) throw new Error("سعر الوحدة غير صالح");
  const waste = line.wastePercent ?? 0;
  if (!Number.isFinite(waste) || waste < 0 || waste > 100) throw new Error("نسبة الهالك غير صالحة");
  const netQuantity = line.quantity * (1 + waste / 100);
  return { ...line, netQuantity, total: netQuantity * line.unitPrice };
}
