// Category axis labels (queue names) sized to their text, so a long name is
// neither clipped at the chart's edge nor given room it doesn't need. Chart
// ticks are mono, so a label's width follows from its length alone.

// The room a vertical chart's category axis takes besides its text:
// Recharts puts the text tickSize (6) + tickMargin (2) left of the axis
// line, and 4 more keep it off the panel's edge.
const labelPaddingPx = 12;

export interface CategoryAxisLayout {
  // The axis width in px.
  width: number;
  // The most characters a label shows; a longer one is cut by truncateLabel.
  maxChars: number;
}

// categoryAxisLayout fits the axis to its longest label, up to maxWidthPx.
// charPx is the width of one tick character.
export function categoryAxisLayout(
  labels: string[],
  charPx: number,
  maxWidthPx: number
): CategoryAxisLayout {
  const maxChars = Math.max(
    1,
    Math.floor((maxWidthPx - labelPaddingPx) / charPx)
  );
  const longest = Math.max(0, ...labels.map((l) => Array.from(l).length));
  const chars = Math.min(longest, maxChars);
  return { width: Math.ceil(chars * charPx) + labelPaddingPx, maxChars };
}

// truncateLabel cuts a label longer than maxChars at its end, with an
// ellipsis as its last character: the start of a name is what people read
// first. The chart shows the whole name on hover.
export function truncateLabel(label: string, maxChars: number): string {
  const chars = Array.from(label);
  if (chars.length <= maxChars) return label;
  return chars.slice(0, Math.max(0, maxChars - 1)).join("") + "…";
}
