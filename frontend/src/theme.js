import { createTheme } from '@mui/material/styles';
import { COLORS, FONT } from './config';

const RULE = `1px solid ${COLORS.ink}`;

/** Drawn like a recorded plat: ink lines on paper, square corners, and pink for the user's own marks. */
export default createTheme({
  palette: {
    background: { default: COLORS.film, paper: COLORS.paper },
    primary:    { main: COLORS.ink },
    secondary:  { main: COLORS.mark },
    success:    { main: COLORS.fits },
    error:      { main: COLORS.fails },
    text:       { primary: COLORS.ink, secondary: COLORS.faded },
    divider:    COLORS.hairline,
    action:     { hover: 'rgba(23,35,29,0.05)', selected: 'rgba(23,35,29,0.08)' },
  },
  shape: { borderRadius: 2 },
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
        ':focus-visible': { outline: `2px solid ${COLORS.mark}`, outlineOffset: 2 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { paddingTop: 4, paddingBottom: 4, fontSize: 13, lineHeight: 1.45 },
        icon: { fontSize: 18, marginRight: 8 },
        standardWarning: { backgroundColor: '#f6e8c3', color: '#4d3400', '& .MuiAlert-icon': { color: '#6b4700' } },
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
    },
    MuiButton: {
      defaultProps: { size: 'small', disableElevation: true },
      styleOverrides: {
        root:      { textTransform: 'none', fontWeight: 600, fontSize: 14, lineHeight: 1.5 },
        sizeLarge: { fontSize: 16, paddingTop: 10, paddingBottom: 10 },
        contained: { '&:hover': { backgroundColor: '#2c3d34' } },
        outlined:  { borderColor: COLORS.ink },
        text:      { '&:hover': { textDecoration: 'underline', textUnderlineOffset: 4 } },
      },
    },
    MuiDialog: {
      styleOverrides: { paper: { border: RULE, boxShadow: 'none' } },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { marginLeft: 0 } },
    },
    MuiPopover: {
      defaultProps: { elevation: 0 },
      styleOverrides: { paper: { border: RULE } },
    },
    MuiTabs: {
      styleOverrides: {
        root:      { minHeight: 44, borderBottom: `1px solid ${COLORS.hairline}` },
        indicator: { height: 3, backgroundColor: COLORS.mark },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, fontSize: 14, minHeight: 44 },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { fontSize: 13, padding: '6px 6px', borderColor: COLORS.hairline },
        head: { fontWeight: 600, borderColor: COLORS.ink },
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
