import { Alert, Box, Button, CircularProgress, Link, Typography } from '@mui/material';
import { addedOverlays, formatDay, zoningWarnings } from '../zoning';
import { FoldedList } from './shared';

const CodeLink = ({ href, children }) => <Link href={href} target="_blank" rel="noopener" color="inherit">{children}</Link>;

function Caption(props) {
  return <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }} {...props} />;
}

/** Where the rules in the form came from, or why they have to be typed in. `lookup` is undefined while it runs. */
export default function ZoningFound({ lookup, onRetry }) {
  if (!lookup) {
    return (
      <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <CircularProgress size={14} />
        <Typography variant="caption" color="text.secondary">Looking up the zoning…</Typography>
      </Box>
    );
  }
  if (lookup.failed) {
    return (
      <Alert severity="warning" sx={{ mb: 1.5 }} action={<Button color="inherit" onClick={onRetry}>Try again</Button>}>
        The zoning map did not answer. You can also enter the rules yourself.
      </Alert>
    );
  }
  const { zoning, conditions_urls: conditionsUrls } = lookup;
  if (!zoning) {
    return <Caption>The city or county zoning code lists these numbers for the parcel&apos;s district.</Caption>;
  }

  const { rules, rules_apply: rulesApply, place, code_url: codeUrl, districts } = zoning;
  const warnings = zoningWarnings(zoning);
  return (
    <>
      {warnings.length > 0 && (
        <Alert severity="warning" sx={{ mb: 1.5 }}>
          {warnings.map(({ text, url, isConditions }) => (
            <Box key={text} sx={{ mb: 0.75 }}>
              {text}
              {url && <> <CodeLink href={url}>Read the rules</CodeLink></>}
              {isConditions && conditionsUrls.map((href, i) => (
                <span key={href}> <CodeLink href={href}>Read the conditions{conditionsUrls.length > 1 && ` (${i + 1})`}</CodeLink></span>
              ))}
            </Box>
          ))}
          {!rulesApply && 'So we did not fill in the lot rules. Enter the ones that apply.'}
        </Alert>
      )}
      {rules && rulesApply && (
        <>
          <Caption sx={{ mb: 0.5 }}>
            Filled in for {districts[0].label} from <CodeLink href={rules.url}>{rules.section}</CodeLink>, checked {formatDay(rules.checked_on)}.
          </Caption>
          <FoldedList title={`${rules.not_tested.length + addedOverlays(zoning).length} more rules to check yourself`}>
            {[...addedOverlays(zoning).map((o) => `${o.name}: ${o.effect}`), ...rules.not_tested]}
          </FoldedList>
        </>
      )}
      {!rules && rulesApply && (
        <Caption>
          {place} zones this {districts[0].label}. We have no lot rules on file for it, so enter them
          from <CodeLink href={codeUrl}>the zoning code</CodeLink>.
        </Caption>
      )}
    </>
  );
}
