import { moonNodeLongitude } from "@/lib/astronomy/apparent";

/**
 * Rahu (the Moon's ascending node) / Ketu (the descending node, Rahu + 180°).
 *
 * The app uses the TRUE (osculating) node, BizPandit's KP convention: the node
 * of the orbit the Moon is on at that instant, computed from its DE440s
 * position and velocity. The MEAN node formula (Meeus, "Astronomical
 * Algorithms", ch. 47) is kept only for comparison with the old Swiss
 * baseline. The choice is named wherever Rahu/Ketu are displayed —
 * KUNDALI_SPEC.md requires that it never be silent.
 */

export type NodeType = "true" | "mean";

const NODE_CHOICE_LABELS: Record<NodeType, string> = {
  true: "True Node (osculating, from the JPL DE440s Moon), not Mean Node",
  mean: "Mean Node (Meeus mean-orbit formula, not True Node)",
};

/** Half the interval the true node's speed is measured over, days. */
const SPEED_STEP = 0.01;

export const trueNodeLongitude = moonNodeLongitude;

/** The true node oscillates, so it is sometimes direct (positive). */
export function trueNodeSpeedDegPerDay(julianDayUt: number): number {
  const change =
    moonNodeLongitude(julianDayUt + SPEED_STEP) - moonNodeLongitude(julianDayUt - SPEED_STEP);
  return (((change + 540) % 360) - 180) / (2 * SPEED_STEP);
}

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
  // The mean node regresses steadily, so its rate is a constant.
  return -0.0529539;
}

/** Rahu's tropical longitude and speed, with the label that names the choice. */
export function lunarNode(julianDayUt: number, type: NodeType = "true") {
  const label = NODE_CHOICE_LABELS[type];
  return type === "true"
    ? {
        longitude: trueNodeLongitude(julianDayUt),
        speedDegPerDay: trueNodeSpeedDegPerDay(julianDayUt),
        label,
      }
    : {
        longitude: meanNodeLongitude(julianDayUt),
        speedDegPerDay: meanNodeSpeedDegPerDay(),
        label,
      };
}
