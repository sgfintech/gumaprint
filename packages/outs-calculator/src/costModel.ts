// The founder's scenario-pricing model, decoded from his own workbooks
// ("All Computations_New.xlsx", "Ysquivel Perfume Box.xlsx", Sept 2022 -
// found 2026-08-27). Column names are HIS, verbatim.
//
// Structure per scenario block (3 spreadsheet rows):
//   row 1 = quantities   (A=order qty; C=PAPER large sheets; E=RUNNING
//           SIZE sheets = C x cutsPerPaper; the outs from the Illustrator
//           gang-up hides as a literal multiplier: D-row formula =E*outs)
//   row 2 = unit prices  (A=candidate selling price per pc; C=price/sheet;
//           per-component unit costs)
//   row 3 = products; TOTAL = sum of component costs; GROSS = qty*price;
//           NET = GROSS - TOTAL
//
// He prices by iterating scenarios (qty x candidate price) and reading
// NET - not by a fixed markup percentage. PMOS keeps that method.

export interface CostComponent {
  /** Founder's column name: CTP, DIGITAL, "1 1K", "PER/1K", BLADE1,
   *  BLADE2, CLICHÉ, DIECUT1, DIECUT2, LALAMOVE, PLASTIC, UV, stamping,
   *  gluing ... */
  name: string;
  qty: number;
  unitCost: number;
}

export interface Scenario {
  label?: string;
  quantity: number;        // order qty (A row 1)
  pricePerPc: number;      // candidate selling price (A row 2)
  paperSheets: number;     // PAPER (C row 1) - large sheets bought
  paperPricePerSheet: number; // C row 2
  cutsPerPaper: number;    // RUNNING SIZE = paperSheets x this (his E=C*2)
  outsPerRunning: number;  // the multiplier hidden in his D formula
  components: CostComponent[];
}

export interface ScenarioResult {
  runningSheets: number;
  piecesYield: number;     // runningSheets x outsPerRunning (his D row 1)
  paperCost: number;
  componentCosts: { name: string; cost: number }[];
  totalCost: number;       // his TOTAL
  gross: number;           // his GROSS (qty x price/pc)
  net: number;             // his NET
  yieldCoversOrder: boolean; // piecesYield >= quantity (waste headroom)
}

export function evaluateScenario(s: Scenario): ScenarioResult {
  const runningSheets = s.paperSheets * s.cutsPerPaper;
  const piecesYield = runningSheets * s.outsPerRunning;
  const paperCost = s.paperSheets * s.paperPricePerSheet;
  const componentCosts = s.components.map((c) => ({
    name: c.name,
    cost: c.qty * c.unitCost,
  }));
  const totalCost =
    paperCost + componentCosts.reduce((a, c) => a + c.cost, 0);
  const gross = s.quantity * s.pricePerPc;
  return {
    runningSheets,
    piecesYield,
    paperCost,
    componentCosts,
    totalCost,
    gross,
    net: gross - totalCost,
    yieldCoversOrder: piecesYield >= s.quantity,
  };
}

/** Compare candidate prices the way the founder's blocks do: same job,
 *  several (quantity, price) scenarios, read the NET on each. */
export function compareScenarios(list: Scenario[]): ScenarioResult[] {
  return list.map(evaluateScenario);
}
