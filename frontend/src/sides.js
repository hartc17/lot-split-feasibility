/**
 * The sides of a parcel, as a person would name them.
 *
 * Parcel data often draws one straight side as several edges, and a curved one as dozens.
 * Picking a single edge would then understate the road frontage, so edges that run on in
 * nearly the same direction count as one side.
 */

const SAME_SIDE_DEG = 20;  // The most one edge may turn from the edge before it.
const WHOLE_SIDE_DEG = 45; // The most a side may turn in all, so a round lot still has sides.
const SLIVER_FT = 3;       // Edges this short are drawing noise, and their direction means nothing.

const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];

const degrees = ([x, y]) => (Math.atan2(y, x) * 180) / Math.PI;
const turn = (from, to) => Math.abs(((to - from + 540) % 360) - 180);

/** `edges` are the API's `{index, length_ft}`. Returns `{edges: [index], lengthFt, name}` in ring order. */
export function parcelSides(polygon4326, edges) {
  const ring = polygon4326.coordinates[0];
  // A degree of longitude is shorter than one of latitude.
  const flatten = Math.cos((ring[0][1] * Math.PI) / 180);
  const vector = (from, to) => [(to[0] - from[0]) * flatten, to[1] - from[1]];
  const heading = ({ index }) => degrees(vector(ring[index], ring[index + 1]));

  const sliverFt = Math.min(SLIVER_FT, Math.max(...edges.map((e) => e.length_ft)) / 4);
  const isSliver = (e) => e.length_ft < sliverFt;

  // The ring can start in the middle of a side, so begin at the sharpest corner instead.
  const main = edges.filter((e) => !isSliver(e));
  const turns = main.map((e, i) => turn(heading(main.at(i - 1)), heading(e)));
  const start = edges.indexOf(main[turns.indexOf(Math.max(...turns))]);

  const runs = [];
  for (const edge of [...edges.slice(start), ...edges.slice(0, start)]) {
    const run = runs.at(-1);
    if (run && isSliver(edge)) {
      run.edges.push(edge);
      continue;
    }
    const now = heading(edge);
    if (run && turn(run.last, now) <= SAME_SIDE_DEG && turn(run.first, now) <= WHOLE_SIDE_DEG) {
      run.edges.push(edge);
      run.last = now;
    } else {
      runs.push({ edges: [edge], first: now, last: now });
    }
  }

  const doubleArea = ring.slice(1).reduce((sum, [x, y], i) => sum + ring[i][0] * y - x * ring[i][1], 0);
  const outward = doubleArea > 0 ? -90 : 90;
  return runs.map((run) => {
    const along = degrees(vector(ring[run.edges[0].index], ring[run.edges.at(-1).index + 1]));
    const compass = Math.round((along + outward + 360) / 45) % 8;
    return {
      edges: run.edges.map((e) => e.index),
      lengthFt: run.edges.reduce((sum, e) => sum + e.length_ft, 0),
      name: `${COMPASS[compass]} side`,
    };
  });
}

/** The sides the user marked as facing the road. `selected` are edge numbers. */
export const roadSides = (sides, selected) => sides.filter((s) => s.edges.some((i) => selected.includes(i)));
