import type { Dataset } from "../../domain/types.js";
import { analyzeUncertaintyFrontier } from "./frontier-analysis.js";
import type { UncertaintyFrontier } from "./types.js";

export { analyzeUncertaintyFrontier } from "./frontier-analysis.js";

export function createUncertaintyFrontier(dataset: Dataset): UncertaintyFrontier {
  return {
    analyzeChange(changeId: string) {
      return analyzeUncertaintyFrontier(dataset, changeId);
    },
  };
}
