import { Component, lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PublicLayout } from "./layouts/PublicLayout";
import { AppLayout } from "./layouts/AppLayout";
const HomePage = lazy(() => import("../website/pages/HomePage").then((module) => ({ default: module.HomePage })));
const AboutPage = lazy(() => import("../website/pages/AboutPage").then((module) => ({ default: module.AboutPage })));
const ServicesPage = lazy(() => import("../website/pages/ServicesPage").then((module) => ({ default: module.ServicesPage })));
const ContactPage = lazy(() => import("../website/pages/ContactPage").then((module) => ({ default: module.ContactPage })));
const RequestFilePage = lazy(() => import("../website/pages/RequestFilePage").then((module) => ({ default: module.RequestFilePage })));
const ReturnFilePage = lazy(() => import("../website/pages/ReturnFilePage").then((module) => ({ default: module.ReturnFilePage })));
const TrackRequestPage = lazy(() => import("../website/pages/TrackRequestPage").then((module) => ({ default: module.TrackRequestPage })));
const PrivacyPage = lazy(() => import("../website/pages/PrivacyPage").then((module) => ({ default: module.PrivacyPage })));
const LoginPage = lazy(() => import("../application/auth/LoginPage").then((module) => ({ default: module.LoginPage })));
const DashboardPage = lazy(() => import("../application/dashboard/DashboardPage").then((module) => ({ default: module.DashboardPage })));
const StudentsPage = lazy(() => import("../application/students/StudentsPage").then((module) => ({ default: module.StudentsPage })));
const FilesPage = lazy(() => import("../application/files/FilesPage").then((module) => ({ default: module.FilesPage })));
const LocationsPage = lazy(() => import("../application/locations/LocationsPage").then((module) => ({ default: module.LocationsPage })));
const MovementsPage = lazy(() => import("../application/movements/MovementsPage").then((module) => ({ default: module.MovementsPage })));
const RequestsPage = lazy(() => import("../application/requests/RequestsPage").then((module) => ({ default: module.RequestsPage })));
const BarcodePage = lazy(() => import("../application/barcodes/BarcodePage").then((module) => ({ default: module.BarcodePage })));
const ArchivePage = lazy(() => import("../application/archive/ArchivePage").then((module) => ({ default: module.ArchivePage })));
const ReportsPage = lazy(() => import("../application/reports/ReportsPage").then((module) => ({ default: module.ReportsPage })));
const SettingsPage = lazy(() => import("../application/settings/SettingsPage").then((module) => ({ default: module.SettingsPage })));
import { AuthProvider } from "../services/auth/AuthContext";
import { ProtectedRoute } from "./ProtectedRoute";
import { RegistryDemoProvider } from "../application/shared/RegistryDemoContext";
import "../application/shared/RegistryWorkflows.css";
import "../application/shared/PortalPolish.css";
import "./App.css";

class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <section className="route-load-error" role="alert"><h1>This page could not be opened</h1><p>Check your connection and reload. Your saved Registry data has not been changed.</p><button className="primary-action" type="button" onClick={() => window.location.reload()}>Reload page</button></section>;
    }
    return this.props.children;
  }
}

export function App() {
  return <AuthProvider><RegistryDemoProvider><RouteErrorBoundary><Suspense fallback={<div className="route-loading" role="status" aria-live="polite">Loading Registry page…</div>}><Routes>
    <Route element={<PublicLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/services" element={<ServicesPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/request-file" element={<RequestFilePage />} />
      <Route path="/request-status" element={<TrackRequestPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/return/:token" element={<ReturnFilePage />} />
      <Route path="/authorize/:token" element={<Navigate to="/request-status" replace />} />
    </Route>
    <Route path="/admin" element={<LoginPage />} />
    <Route path="/login" element={<Navigate to="/admin" replace />} />
    <Route path="/app" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
      <Route index element={<ProtectedRoute permission="DASHBOARD_VIEW"><DashboardPage /></ProtectedRoute>} />
      <Route path="students" element={<ProtectedRoute permission="STUDENTS_READ"><StudentsPage /></ProtectedRoute>} />
      <Route path="files" element={<ProtectedRoute permission="FILES_READ"><FilesPage /></ProtectedRoute>} />
      <Route path="locations" element={<ProtectedRoute permission="LOCATIONS_READ"><LocationsPage /></ProtectedRoute>} />
      <Route path="movements" element={<ProtectedRoute permission="MOVEMENTS_READ"><MovementsPage /></ProtectedRoute>} />
      <Route path="barcodes" element={<ProtectedRoute permission="BARCODES_USE"><BarcodePage /></ProtectedRoute>} />
      <Route path="archive" element={<ProtectedRoute permission="ARCHIVE_READ"><ArchivePage /></ProtectedRoute>} />
      <Route path="reports" element={<ProtectedRoute permission="REPORTS_VIEW"><ReportsPage /></ProtectedRoute>} />
      <Route path="requests" element={<ProtectedRoute permission="FILE_REQUESTS_READ"><RequestsPage /></ProtectedRoute>} />
      <Route path="settings" element={<ProtectedRoute permission="SETTINGS_MANAGE"><SettingsPage /></ProtectedRoute>} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense></RouteErrorBoundary></RegistryDemoProvider></AuthProvider>;
}
