/**
 * Rahu (Moon's mean ascending node) / Ketu (mean descending node).
 *
 * Rahu/Ketu are not physical bodies JPL Horizons can be asked to return a
 * position for — they are derived from a formula for the Moon's orbital
 * node. This uses the standard Mean Node formula (Meeus, "Astronomical
 * Algorithms", ch. 47/22), the same family of formula Swiss Ephemeris's
 * MEAN_NODE mode implements. This choice (Mean Node, not True Node) is
 * explicit and must be documented anywhere Rahu/Ketu are displayed —
 * KUNDALI_SPEC.md requires the Mean/True Node choice never be silent.
 */

const NODE_CHOICE_LABEL = "Mean Node (Meeus mean-orbit formula, not True Node)";

export function meanNodeLongitude(julianDayUt: number): number {
  const T = (julianDayUt - 2451545.0) / 36525; // Julian centuries from J2000.0
  const omega =
    125.0445479 -
    1934.1362891 * T +
    0.0020754 * T * T +
    (T * T * T) / 467441 -
    (T * T * T * T) / 60616000;
  return ((omega % 360) + 360) % 360;
}

export function meanNodeSpeedDegPerDay(): number {
  // The mean node regresses steadily; its instantaneous rate from the T
  // coefficient above is ~ -0.0529539 deg/day. Reported as a constant
  // because the mean-node model (unlike the true node) has no short-period
  // oscillation — this is not an approximation of convenience, it is what
  // "mean" means for this formula.
  return -0.0529539;
}

export { NODE_CHOICE_LABEL };
