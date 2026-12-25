import { Navigate, Route, Routes } from "react-router-dom";
import { PublicLayout } from "./layouts/PublicLayout";
import { AppLayout } from "./layouts/AppLayout";
import { HomePage } from "../website/pages/HomePage";
import { AboutPage } from "../website/pages/AboutPage";
import { ServicesPage } from "../website/pages/ServicesPage";
import { ContactPage } from "../website/pages/ContactPage";
import { RequestFilePage } from "../website/pages/RequestFilePage";
import { ReturnFilePage } from "../website/pages/ReturnFilePage";
import { TrackRequestPage } from "../website/pages/TrackRequestPage";
import { PrivacyPage } from "../website/pages/PrivacyPage";
import { LoginPage } from "../application/auth/LoginPage";
import { DashboardPage } from "../application/dashboard/DashboardPage";
import { StudentsPage } from "../application/students/StudentsPage";
import { FilesPage } from "../application/files/FilesPage";
import { LocationsPage } from "../application/locations/LocationsPage";
import { MovementsPage } from "../application/movements/MovementsPage";
import { RequestsPage } from "../application/requests/RequestsPage";
import { BarcodePage } from "../application/barcodes/BarcodePage";
import { ArchivePage } from "../application/archive/ArchivePage";
import { ReportsPage } from "../application/reports/ReportsPage";
import { SettingsPage } from "../application/settings/SettingsPage";
import { AuthProvider } from "../services/auth/AuthContext";
import { ProtectedRoute } from "./ProtectedRoute";
import { RegistryDemoProvider } from "../application/shared/RegistryDemoContext";
import "../application/shared/RegistryWorkflows.css";
import "../application/shared/PortalPolish.css";

export function App() {
  return <AuthProvider><RegistryDemoProvider><Routes>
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
    <Route path="/login" element={<LoginPage />} />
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
  </Routes></RegistryDemoProvider></AuthProvider>;
}
