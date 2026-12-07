// App.js
import { ConfigProvider, theme as antdThemeApi } from 'antd';
import { BrowserRouter as Router } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { SubscriptionProvider } from './contexts/SubscriptionContext';
import { ToastProvider } from './contexts/ToastContext';
import RoutesV2 from './routes/RoutesV2';
import Layout from './components/layout/Layout';
import './App.css';

// Ant Design speaks the same design tokens as the Tailwind side
// (tailwind.config.js / index.css), so Tables, Modals, Forms and Pickers
// look native to the product rather than default AntD.
const sharedToken = {
  colorPrimary: '#DB2777',
  colorInfo: '#DB2777',
  colorSuccess: '#16A34A',
  colorWarning: '#D97706',
  colorError: '#DC2626',
  colorLink: '#DB2777',
  borderRadius: 10,
  borderRadiusLG: 14,
  borderRadiusSM: 8,
  controlHeight: 38,
  controlHeightLG: 44,
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  fontSize: 14,
  motionDurationMid: '0.18s',
  wireframe: false,
};

const lightToken = {
  ...sharedToken,
  colorBgLayout: '#F4F4FF',
  colorBgContainer: '#FFFFFF',
  colorBgElevated: '#FFFFFF',
  colorBorder: '#C3C8F0',
  colorFillSecondary: '#EEF0FF',
  colorBorderSecondary: '#DDE3FF',
  colorText: '#191970',
  colorTextSecondary: '#45458D',
  colorTextTertiary: '#62669F',
  colorTextQuaternary: '#9C9FD6',
  colorFillAlter: '#F4F4FF',
  boxShadow: '0 12px 32px -10px rgba(25, 25, 112, 0.14), 0 4px 8px -4px rgba(25, 25, 112, 0.06)',
  boxShadowSecondary: '0 12px 32px -10px rgba(25, 25, 112, 0.14), 0 4px 8px -4px rgba(25, 25, 112, 0.06)',
};

const darkToken = {
  ...sharedToken,
  colorPrimary: '#EC4899',
  colorInfo: '#EC4899',
  colorLink: '#F472B6',
  colorBgLayout: '#0C0C2A',
  colorBgContainer: '#15153C',
  colorBgElevated: '#1D1D4C',
  colorBorder: '#3E3E7C',
  colorBorderSecondary: '#2C2C62',
  colorText: '#EEF0FF',
  colorTextSecondary: '#B2B4E4',
  colorFillAlter: '#1D1D4C',
};

const components = {
  Button: { fontWeight: 600, primaryShadow: '0 6px 20px -6px rgba(219, 39, 119, 0.45)' },
  Table: { headerSplitColor: 'transparent', cellPaddingBlock: 14 },
  Modal: { borderRadiusLG: 18, titleFontSize: 18 },
  Tabs: { titleFontSize: 14, inkBarColor: '#DB2777' },
  Card: { borderRadiusLG: 16 },
  Tag: { borderRadiusSM: 999 },
  Menu: { itemBorderRadius: 10 },
};

function AntdThemeBridge({ children }) {
  const { isDarkMode } = useTheme();
  return (
    <ConfigProvider
      theme={{
        algorithm: isDarkMode ? antdThemeApi.darkAlgorithm : antdThemeApi.defaultAlgorithm,
        token: isDarkMode ? darkToken : lightToken,
        components,
      }}
    >
      {children}
    </ConfigProvider>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <ThemeProvider>
          <AntdThemeBridge>
            <SubscriptionProvider>
              <ToastProvider>
                <div className="App">
                  <Layout>
                    <RoutesV2 />
                  </Layout>
                </div>
              </ToastProvider>
            </SubscriptionProvider>
          </AntdThemeBridge>
        </ThemeProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
