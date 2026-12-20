import { Navigate } from "react-router-dom";
import { useAuth } from "../services/auth/useAuth";

export function ProtectedRoute({ children, permission }: { children: React.ReactNode; permission?: string }) {
  const { user, loading, permissions, accessLoading } = useAuth();
  if (loading) return <p>Checking staff session…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (permission && accessLoading) return <p>Loading your registry access…</p>;
  if (permission && !permissions.includes(permission)) return <section className="registry-page"><h1>Access not assigned</h1><p>Your staff account does not have permission to open this section. Ask the Head of Registry to review your access.</p></section>;
  return <>{children}</>;
}
