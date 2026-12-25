import { COLORS, MAP_LAYER_STYLES } from '../config';
import { sketch } from '../sites';

const SIZE = 44;

/** The parcel's shape in miniature, with its suggested lots once it has been checked. */
export default function ParcelSketch({ site }) {
  const { outline, lots } = sketch(site, SIZE);
  const { colors } = MAP_LAYER_STYLES.proposedLot;
  return (
    <svg width={SIZE} height={SIZE} aria-hidden="true" style={{ display: 'block', boxSizing: 'content-box', padding: 6, borderRadius: 10, background: COLORS.film }} strokeLinejoin="round">
      <path d={outline} fill={COLORS.paper} stroke={COLORS.ink} strokeWidth="1.75" strokeDasharray={site.results ? undefined : '3 2.5'} />
      {lots.map((path, i) => (
        <path key={i} d={path} fill={colors[i % colors.length]} fillOpacity="0.6" stroke={COLORS.ink} strokeWidth="1.25" />
      ))}
    </svg>
  );
}
