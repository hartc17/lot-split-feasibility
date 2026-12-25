import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, CssBaseline } from '@mui/material';
import theme from './theme';
import App from './App';
import ReportView from './components/ReportView';
import 'ol/ol.css';
import '@fontsource-variable/libre-franklin';
import '@fontsource-variable/source-serif-4';

const reportId = window.location.pathname.match(/^\/r\/([^/]+)\/?$/)?.[1];

ReactDOM.createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {reportId ? <ReportView reportId={reportId} /> : <App />}
    </ThemeProvider>
  </StrictMode>,
);
