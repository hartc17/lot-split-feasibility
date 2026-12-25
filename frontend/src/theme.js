import { createTheme } from '@mui/material/styles';
import { COLORS, FONT, HEADLINE_FONT } from './config';

const FLOAT = '0 1px 2px rgba(19,28,43,0.10), 0 4px 16px rgba(19,28,43,0.12)';

/** The look of an investment firm: navy and white, serif headlines, figures that line up. */
export default createTheme({
  palette: {
    background: { default: COLORS.film, paper: COLORS.paper },
    primary:    { main: COLORS.brand },
    secondary:  { main: COLORS.mark },
    success:    { main: COLORS.fits },
    error:      { main: COLORS.fails },
    text:       { primary: COLORS.ink, secondary: COLORS.faded },
    divider:    COLORS.hairline,
    action:     { hover: 'rgba(19,28,43,0.04)', selected: 'rgba(19,28,43,0.07)' },
  },
  shape: { borderRadius: 5 },
  shadows: ['none', ...Array(24).fill(FLOAT)],
  typography: {
    fontFamily: FONT,
    h1:      { fontFamily: HEADLINE_FONT, fontSize: 30, fontWeight: 450, lineHeight: 1.15, letterSpacing: '-0.015em' },
    h2:      { fontSize: 15, fontWeight: 650, lineHeight: 1.35 },
    h3:      { fontSize: 13, fontWeight: 650, lineHeight: 1.4 },
    body2:   { fontSize: 14, lineHeight: 1.5 },
    caption: { fontSize: 13, lineHeight: 1.45 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        'html, body, #root': { height: '100%' },
        body: { fontVariantNumeric: 'tabular-nums' },
        '::selection': { backgroundColor: COLORS.brand, color: COLORS.paper },
        '*': { scrollbarWidth: 'thin', scrollbarColor: '#c0c8d4 transparent' },
        ':focus-visible': { outline: `2px solid ${COLORS.brand}`, outlineOffset: 2 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { padding: '6px 14px', fontSize: 13, lineHeight: 1.45, color: COLORS.ink, backgroundColor: COLORS.film },
        icon: { fontSize: 18, marginRight: 10 },
        standardWarning: { backgroundColor: '#faf0d9', color: '#4d3400', '& .MuiAlert-icon': { color: '#9a6700' } },
        standardError: { backgroundColor: '#f9e8e6', color: '#5f1712', '& .MuiAlert-icon': { color: COLORS.fails } },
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
          borderColor: '#c5cdd9', padding: '5px 13px',
          '&:hover': { borderColor: COLORS.brand, backgroundColor: COLORS.film },
        },
      },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 8 } },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { marginLeft: 0 } },
    },
    MuiTabs: {
      styleOverrides: {
        root:      { minHeight: 42 },
        indicator: { backgroundColor: COLORS.brand },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, fontSize: 14, minHeight: 42, padding: '8px 16px', '&.Mui-selected': { color: COLORS.ink } },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { fontSize: 13, padding: '6px 6px', borderColor: COLORS.hairline },
        head: { fontWeight: 600, color: COLORS.faded, backgroundColor: COLORS.film },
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
