import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import api from './api';
import { I18nProvider } from './contexts/I18nContext';
import { PublicConfigProvider } from './contexts/PublicConfigContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import AcceptInvitePage from './pages/AcceptInvitePage';
import HomePage from './pages/HomePage';
import DashboardPage from './pages/DashboardPage';
import ItemsPage from './pages/ItemsPage';
import NewItemPage from './pages/NewItemPage';
import BatchItemPage from './pages/BatchItemPage';
import ConnectMcpPage from './mcp/ConnectMcpPage'; // MCP for organizations (isolated feature — remove with src/mcp/)
import ItemDetailPage from './pages/ItemDetailPage';
import MatchesPage from './pages/MatchesPage';
import ItemMatchesPage from './pages/ItemMatchesPage';
import TeamPage from './pages/TeamPage';
import SitesPage from './pages/SitesPage';
import SiteDetailPage from './pages/SiteDetailPage';
import SubscriptionPage from './pages/SubscriptionPage';
import SettingsPage from './pages/SettingsPage';
import EventsPage from './pages/EventsPage';
import EventDetailPage from './pages/EventDetailPage';
import EventFormPage from './pages/EventFormPage';
import ConfirmPickupPage from './pages/ConfirmPickupPage';
import ShipmentsPage from './pages/ShipmentsPage';
import ShipmentDetailPage from './pages/ShipmentDetailPage';
import DesignSystemPage from './pages/DesignSystemPage';

function ProtectedRoute({ children, auth }) {
  if (!auth) return <Navigate to="/login" replace />;
  return children;
}

function AppShell({ auth, onLogout, children }) {
  return (
    <Layout auth={auth} onLogout={onLogout}>
      {children}
    </Layout>
  );
}

export default function App() {
  const [auth, setAuth] = useState(null);   // { user, organization, org_role }
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/business/auth/me')
      .then(res => setAuth(res.data))
      .catch(() => setAuth(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="w-6 h-6 border-2 border-stone-900 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const handleLogin = (data) => {
    setAuth(data);
    window.location.href = '/';
  };

  const handleLogout = () => {
    setAuth(null);
    window.location.href = '/login';
  };

  return (
    <I18nProvider>
    <PublicConfigProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={
          auth ? <Navigate to="/" replace /> : <LoginPage onLogin={handleLogin} />
        } />

        <Route path="/connect/mcp" element={<ConnectMcpPage auth={auth} />} />

        <Route path="/accept-invite" element={
          <AcceptInvitePage onLogin={handleLogin} />
        } />

        <Route path="/" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <HomePage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/dashboard" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <DashboardPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/items" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <ItemsPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/items/new" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <NewItemPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/items/batch" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <BatchItemPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/items/:itemId/edit" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <NewItemPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/items/:itemId" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <ItemDetailPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/matches" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <MatchesPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/matches/:itemId" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <ItemMatchesPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/sites" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              {auth?.org_role === 'admin' ? <SitesPage auth={auth} /> : <Navigate to="/" replace />}
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/sites/:siteId" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              {auth?.org_role === 'admin' ? <SiteDetailPage auth={auth} /> : <Navigate to="/" replace />}
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/team" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <TeamPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/subscription" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <SubscriptionPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/events" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <EventsPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/events/new" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <EventFormPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/events/:eventId/edit" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <EventFormPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/events/:eventId" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <EventDetailPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/pickups" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <ConfirmPickupPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/shipments" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <ShipmentsPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/shipments/:shipmentId" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <ShipmentDetailPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/settings" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <SettingsPage auth={auth} />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="/design-system" element={
          <ProtectedRoute auth={auth}>
            <AppShell auth={auth} onLogout={handleLogout}>
              <DesignSystemPage />
            </AppShell>
          </ProtectedRoute>
        } />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
    </PublicConfigProvider>
    </I18nProvider>
  );
}
