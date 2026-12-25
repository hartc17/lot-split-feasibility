import { createTheme } from '@mui/material/styles';
import { COLORS, FONT } from './config';

const FLOAT = '0 1px 2px rgba(23,35,29,0.08), 0 8px 24px rgba(23,35,29,0.12)';

/** Soft surfaces around a map that is drawn like a plat. Tone and space separate things, not lines. */
export default createTheme({
  palette: {
    background: { default: COLORS.film, paper: COLORS.paper },
    primary:    { main: COLORS.brand },
    secondary:  { main: COLORS.mark },
    success:    { main: COLORS.fits },
    error:      { main: COLORS.fails },
    text:       { primary: COLORS.ink, secondary: COLORS.faded },
    divider:    COLORS.hairline,
    action:     { hover: 'rgba(23,35,29,0.05)', selected: 'rgba(23,35,29,0.08)' },
  },
  shape: { borderRadius: 10 },
  shadows: ['none', ...Array(24).fill(FLOAT)],
  typography: {
    fontFamily: FONT,
    h1:      { fontSize: 28, fontWeight: 650, lineHeight: 1.15, letterSpacing: '-0.01em' },
    h2:      { fontSize: 16, fontWeight: 650, lineHeight: 1.35 },
    h3:      { fontSize: 13, fontWeight: 650, lineHeight: 1.4 },
    body2:   { fontSize: 14, lineHeight: 1.5 },
    caption: { fontSize: 13, lineHeight: 1.45 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        'html, body, #root': { height: '100%' },
        '::selection': { backgroundColor: COLORS.mark, color: COLORS.paper },
        '*': { scrollbarWidth: 'thin', scrollbarColor: '#c3cac3 transparent' },
        ':focus-visible': { outline: `2px solid ${COLORS.mark}`, outlineOffset: 2 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { padding: '6px 14px', fontSize: 13, lineHeight: 1.45, color: COLORS.ink, backgroundColor: COLORS.film },
        icon: { fontSize: 18, marginRight: 10 },
        standardWarning: { backgroundColor: '#fbf0d5', color: '#4d3400', '& .MuiAlert-icon': { color: '#9a6700' } },
        standardError: { backgroundColor: '#fbe9e7', color: '#5f1712', '& .MuiAlert-icon': { color: COLORS.fails } },
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
    },
    MuiButton: {
      defaultProps: { size: 'small', disableElevation: true },
      styleOverrides: {
        root:      { textTransform: 'none', fontWeight: 600, fontSize: 14, lineHeight: 1.5, paddingTop: 6, paddingBottom: 6 },
        sizeLarge: { fontSize: 16, paddingTop: 11, paddingBottom: 11 },
        text:      { paddingLeft: 8, paddingRight: 8 },
        outlined:  {
          border: 0, padding: '7px 14px', backgroundColor: COLORS.film,
          '&:hover': { border: 0, backgroundColor: '#e4e8e1' },
        },
      },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 16 } },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { marginLeft: 0 } },
    },
    MuiTabs: {
      styleOverrides: {
        // A segmented control: the indicator is the raised piece behind the chosen tab.
        root:      { minHeight: 40, padding: 3, borderRadius: 10, backgroundColor: COLORS.film },
        indicator: { height: '100%', borderRadius: 8, backgroundColor: COLORS.paper, boxShadow: '0 1px 3px rgba(23,35,29,0.16)' },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, fontSize: 14, minHeight: 34, padding: '4px 16px', zIndex: 1, '&.Mui-selected': { color: COLORS.ink } },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { fontSize: 13, padding: '6px 6px', borderColor: COLORS.hairline },
        head: { fontWeight: 500, color: COLORS.faded },
      },
    },
    MuiTextField: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: {
          '& .MuiInputBase-root': { fontSize: 14 },
          '& .MuiInputLabel-root': { fontSize: 14 },
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { backgroundColor: COLORS.ink, fontSize: 12 },
        arrow:   { color: COLORS.ink },
      },
    },
  },
});
