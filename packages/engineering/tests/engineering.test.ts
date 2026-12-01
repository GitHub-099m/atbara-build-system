import { describe, expect, it } from "vitest";
import { priceBoqLine, quickEstimate } from "../src";

describe("quickEstimate", () => {
  it("calculates quantities and cost with waste", () => {
    const result = quickEstimate({
      builtAreaM2: 100, floors: 1,
      rates: { concreteM3PerM2: 0.1, cementTonPerM2: 0.1, blockUnitsPerM2: 10 },
      prices: { concreteM3: 100, cementTon: 200, blockUnit: 3 },
      wastePercent: 10,
    });
    expect(result.quantities.concreteM3).toBeCloseTo(11);
    expect(result.quantities.cementTons).toBeCloseTo(11);
    expect(result.quantities.blockUnits).toBe(1100);
    expect(result.costs.total).toBeCloseTo(1100 + 2200 + 3300);
  });

  it("rejects fractional floor counts", () => {
    expect(() => quickEstimate({
      builtAreaM2: 100, floors: 1.5,
      rates: { concreteM3PerM2: 0.1, cementTonPerM2: 0.1, blockUnitsPerM2: 10 },
      prices: { concreteM3: 100, cementTon: 200, blockUnit: 3 },
      wastePercent: 0,
    })).toThrow();
  });
});

describe("priceBoqLine", () => {
  it("prices a BOQ line including waste", () => {
    const line = priceBoqLine({ description: "خرسانة", quantity: 10, unit: "م³", unitPrice: 500, wastePercent: 5 });
    expect(line.netQuantity).toBeCloseTo(10.5);
    expect(line.total).toBeCloseTo(5250);
  });
});
