/** What the check found, in the order an analyst asks: is it allowed, who approves it, what is in the way. */

const FLOOD = 'FLOOD_ZONE_EXPOSURE';
const LISTED_ELSEWHERE = [FLOOD, 'NO_FOOTPRINT_DATA'];

function needs(scenario) {
  return [
    scenario.requires_variance && 'a variance',
    scenario.requires_rezone && 'a rezone',
    scenario.requires_flag_lot_provision && 'a flag lot',
  ].filter(Boolean);
}

/** `{title, detail, isClear}` for each check of this layout. Flood zones have their own, because they are on the map. */
export function layoutFindings(scenario, notChecked) {
  const needed = needs(scenario);
  const isStaffApproval = scenario.subdivision_review_tier === 'ADMINISTRATIVE_MINOR';
  const findings = [
    {
      title: 'Zoning rules',
      detail: needed.length > 0 ? `This split needs ${needed.join(' and ')}.` : 'This split meets every zoning rule used.',
      isClear: needed.length === 0,
    },
    {
      title: 'Approval',
      detail: isStaffApproval ? 'Few enough lots for staff to approve, without a public hearing.' : 'Needs planning commission review and a public hearing.',
      isClear: isStaffApproval,
    },
  ];
  if (!notChecked.includes('EXISTING_BUILDINGS')) {
    findings.push({
      title: 'Existing buildings',
      detail: 'The new lot lines clear every building on record. Building data can miss newer ones, so compare with the Satellite base map.',
      isClear: true,
    });
  }
  const others = scenario.risk_flags.filter((flag) => !LISTED_ELSEWHERE.includes(flag.category));
  return [...findings, ...others.map((flag) => ({ title: 'Watch out', detail: flag.message, isClear: false }))];
}

/** The flood zones on and near the parcel. `worst` first in both lists. `riskOrder` is worst first. */
export function floodFinding(zones, riskOrder, flags) {
  const shares = riskOrder
    .filter((risk) => zones.some((z) => z.risk === risk))
    .map((risk) => ({ risk, share: zones.filter((z) => z.risk === risk).reduce((sum, z) => sum + z.parcel_pct, 0) }));
  return {
    onParcel: shares.filter((s) => s.share > 0),
    nearby:   shares.filter((s) => s.share === 0),
    effects:  flags.filter((flag) => flag.category === FLOOD).map((flag) => flag.message),
  };
}

/** What to know before anything else: every problem with this layout, in one line each. */
export function headlineProblems(findings, flood, warnings = []) {
  const inFlood = (risk) => flood.onParcel.find((zone) => zone.risk === risk);
  const percent = (share) => (share >= 0.01 ? `${Math.round(share * 100)}%` : 'Under 1%');
  return [
    ...warnings.map((w) => w.text),
    inFlood('FLOODWAY') && `${percent(inFlood('FLOODWAY').share)} of the parcel is in a FEMA floodway, where new building is normally not allowed.`,
    inFlood('HIGH') && `${percent(inFlood('HIGH').share)} of the parcel is in a high-risk flood zone.`,
    ...findings.filter((f) => !f.isClear).map((f) => f.detail),
  ].filter(Boolean);
}

/** Whether a piece of the user's own split is a lot the rules allow. */
export const isAllowedPiece = (piece) => (
  piece.meets_min_lot_size
  && piece.meets_min_frontage
  && piece.meets_min_depth !== false // absent from results saved before depth was a rule
  && piece.has_buildable_envelope
);

/** How far a lot is above or below a minimum, such as "1,296 to spare". */
export function margin(value, minimum) {
  const difference = Math.round(value) - Math.round(minimum);
  if (difference === 0) return 'just enough';
  return `${Math.abs(difference).toLocaleString()} ${difference > 0 ? 'to spare' : 'short'}`;
}
