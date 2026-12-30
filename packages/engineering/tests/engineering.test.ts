import { describe, expect, it } from "vitest";
import { calculateStructuralTakeoff, calculateTradeTakeoff, priceBoqLine, quickEstimate } from "../src";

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


const tradeInput = {
  wastePercent: 10,
  masonry: { wallLengthM: 10, wallHeightM: 3, openingsM2: 3, unitsPerM2: 12 },
  plaster: { wallAreaM2: 40, openingsM2: 4 },
  tiles: { floorAreaM2: 20 },
  paint: { surfaceAreaM2: 30 },
  waterproofing: { areaM2: 10 },
  plumbing: { coldPipeM: 10, hotPipeM: 5, drainagePipeM: 8, fixtures: 2 },
  electrical: { lightingPoints: 3, socketPoints: 4, boards: 1 },
  openings: { doors: 2, windows: 3, glazingM2: 4 },
  hvac: { acUnits: 2, ductAreaM2: 5 },
  external: { pavingM2: 15, fenceLengthM: 12 },
};

describe("calculateTradeTakeoff", () => {
  it("rounds block purchases up to a whole unit after waste", () => {
    const result = calculateTradeTakeoff(tradeInput);
    const blocks = result.lines.find((line) => line.code === "MAS-UNIT");
    expect(blocks?.quantity).toBe(357);
    expect(Number.isInteger(blocks?.quantity)).toBe(true);
  });

  it("does not add percentage waste to count-only fixtures and openings", () => {
    const result = calculateTradeTakeoff(tradeInput);
    expect(result.lines.find((line) => line.code === "PLB-FIX")?.quantity).toBe(2);
    expect(result.lines.find((line) => line.code === "DR-DOOR")?.quantity).toBe(2);
    expect(result.lines.find((line) => line.code === "ELE-LGT")?.quantity).toBeCloseTo(3.3);
  });

  it("rejects openings larger than the measured wall area", () => {
    expect(() => calculateTradeTakeoff({
      ...tradeInput,
      masonry: { ...tradeInput.masonry, openingsM2: 31 },
    })).toThrow();
  });
});

describe("calculateStructuralTakeoff", () => {
  it("calculates concrete, formwork and scheduled reinforcement with waste", () => {
    const result = calculateStructuralTakeoff({
      wastePercent: 10,
      foundations: [{ count: 2, lengthM: 2, widthM: 1, thicknessM: 0.5 }],
      columns: [{ count: 2, widthM: 0.3, depthM: 0.3, heightM: 3 }],
      beams: [],
      slabs: [],
      reinforcement: [{ diameterMm: 10, totalLengthM: 100 }],
    });
    expect(result.totals.concreteM3).toBeCloseTo(2.794);
    expect(result.totals.formworkM2).toBeCloseTo(14.52);
    expect(result.totals.reinforcementKg).toBeCloseTo(67.901);
    expect(result.lines.find((line) => line.code === "FND-1")?.quantity).toBe(2.2);
  });

  it("rejects invalid structural dimensions", () => {
    expect(() => calculateStructuralTakeoff({
      wastePercent: 0,
      foundations: [{ count: 1, lengthM: 0, widthM: 1, thicknessM: 0.5 }],
      columns: [], beams: [], slabs: [], reinforcement: [],
    })).toThrow();
  });
});
