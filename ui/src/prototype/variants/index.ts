// PROTOTYPE (#29), throwaway: the variants, by ?variant= key.
import { Variant } from "./types";
import variantA from "./A";
import variantB from "./B";
import variantC from "./C";

export const variants: Record<"A" | "B" | "C", Variant> = {
  A: variantA,
  B: variantB,
  C: variantC,
};

export const variantNames: Record<"0" | "A" | "B" | "C", string> = {
  "0": "current UI",
  A: variantA.name,
  B: variantB.name,
  C: variantC.name,
};
