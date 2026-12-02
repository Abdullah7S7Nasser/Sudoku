import { applyStep, bit, CELLS, cellName, DIGITS, digits, FULL, nextStep, TECHNIQUES, type Position, type Step } from './engine';
import { compile, variantCandidates, variantConflicts, type Variant } from './variants';

export function variantStep(values: number[], removed: number[] = [], variant: Variant): Step | undefined {
  if (variant.fog) return;
  const masks = variantCandidates(values, variant, removed);
  if (CELLS.some(cell => !values[cell] && !masks[cell])) return;
  const single = CELLS.find(cell => digits(masks[cell]).length === 1);
  if (single !== undefined) {
    const [digit] = digits(masks[single]);
    return { technique: 'naked-single', placements: [{ cell: single, digit }], eliminations: [], evidence: [single],
      explanation: `Row, column, and variant rules leave only ${digit} at ${cellName(single)}.` };
  }
  const { units } = compile(variant);
  for (const unit of units) for (const digit of DIGITS) {
    if (unit.some(cell => values[cell] === digit)) continue;
    const possible = unit.filter(cell => masks[cell] & bit(digit));
    if (possible.length === 1) return { technique: 'hidden-single-line', placements: [{ cell: possible[0], digit }], eliminations: [], evidence: unit,
      explanation: `The highlighted unit must use ${digit} once. Only ${cellName(possible[0])} can take it with these rules.` };
  }
  if (variant.base === 'classic') {
    // The additional candidates can be removed before applying deductions
    // that only require classic houses. Uniqueness patterns do not transfer.
    return nextStep(values, masks.map(mask => FULL & ~mask), { unique: false });
  }
}

export function analyzeVariant(values: number[], removed: number[] = [], variant: Variant) {
  let position: Position = { values, removed };
  const frames = [position];
  const steps: Step[] = [];
  while (position.values.some(value => !value) && steps.length < 300) {
    const step = variantStep(position.values, position.removed, variant);
    if (!step) break;
    position = applyStep(position.values, position.removed, step);
    steps.push(step);
    frames.push(position);
  }
  const solved = position.values.every(Boolean) && !variantConflicts(position.values, variant).size;
  const peak = steps.reduce((rank, step) => Math.max(rank, TECHNIQUES[step.technique].rank), 0);
  const work = steps.reduce((total, step) => total + TECHNIQUES[step.technique].rank ** 2, 0);
  return { frames, steps, solved, difficulty: null, peak, work, profile: 'Studio Variant 1' };
}
