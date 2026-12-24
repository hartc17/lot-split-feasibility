import { createTheme } from '@mui/material/styles';

export default createTheme({
  palette: {
    background: { default: '#f8fafc' },
    primary:    { main: '#1d4ed8' },
    success:    { main: '#15803d' },
    text:       { primary: '#0f172a', secondary: '#526077' },
    divider:    '#e2e8f0',
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: [
      '-apple-system',
      'BlinkMacSystemFont',
      '"Segoe UI"',
      'Roboto',
      'sans-serif',
    ].join(','),
    h1:      { fontSize: 22, fontWeight: 700, lineHeight: 1.25, letterSpacing: '-0.01em' },
    h2:      { fontSize: 14, fontWeight: 600, lineHeight: 1.4 },
    h3:      { fontSize: 12, fontWeight: 600, lineHeight: 1.4 },
    body2:   { fontSize: 13, lineHeight: 1.5 },
    caption: { fontSize: 12, lineHeight: 1.45 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        'html, body, #root': { height: '100%' },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root:    { paddingTop: 2, paddingBottom: 2, fontSize: 12, lineHeight: 1.45 },
        icon:    { fontSize: 18, marginRight: 8 },
      },
    },
    MuiButton: {
      defaultProps: { size: 'small', disableElevation: true },
      styleOverrides: {
        root:      { textTransform: 'none', fontWeight: 600 },
        sizeLarge: { fontSize: 14, paddingTop: 9, paddingBottom: 9 },
      },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { marginLeft: 0 } },
    },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600, fontSize: 13, minHeight: 44 },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { fontSize: 12, padding: '6px 6px', fontVariantNumeric: 'tabular-nums' },
        head: { fontWeight: 600 },
      },
    },
    MuiTextField: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: {
          '& .MuiInputBase-root': { fontSize: 13 },
          '& .MuiInputLabel-root': { fontSize: 13 },
        },
      },
    },
  },
});
