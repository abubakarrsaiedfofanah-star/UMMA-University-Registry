import { createContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../supabase/client";
import { LOCAL_DEMO_ENABLED } from "./demo";

const DEMO_EMAIL = "demo@umma.local";
const DEMO_PASSWORD = "umma-demo-2026";
const DEMO_SESSION_KEY = "umma-registry-demo-session";
const DEMO_SESSION_EXPIRES_KEY = "umma-registry-demo-session-expires";
const IDLE_LIMIT_MS = 20 * 60 * 1000;

function hasValidDemoSession() {
  if (!LOCAL_DEMO_ENABLED || sessionStorage.getItem(DEMO_SESSION_KEY) !== "active") return false;
  const expires = Number(sessionStorage.getItem(DEMO_SESSION_EXPIRES_KEY));
  if (Number.isFinite(expires) && expires > Date.now()) return true;
  sessionStorage.removeItem(DEMO_SESSION_KEY);
  sessionStorage.removeItem(DEMO_SESSION_EXPIRES_KEY);
  return false;
}

type AuthValue = {
  user: Pick<User, "email"> | null;
  session: Session | null;
  loading: boolean;
  isDemo: boolean;
  roles: string[];
  permissions: string[];
  accessLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isDemo, setIsDemo] = useState(
    () => hasValidDemoSession(),
  );
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [accessLoading, setAccessLoading] = useState(true);

  useEffect(() => {
    if (isDemo) {
      setRoles(["HEAD_OF_REGISTRY"]);
      setPermissions(["DASHBOARD_VIEW", "STUDENTS_READ", "STUDENTS_EXPORT", "STUDENTS_STATUS_READ", "STUDENTS_STATUS_WRITE", "FILES_READ", "FILES_WRITE", "LOCATIONS_READ", "LOCATIONS_WRITE", "MOVEMENTS_READ", "MOVEMENTS_WRITE", "FILE_REQUESTS_READ", "FILE_REQUESTS_WRITE", "BARCODES_USE", "ARCHIVE_READ", "ARCHIVE_WRITE", "REPORTS_VIEW", "SETTINGS_MANAGE"]);
      setAccessLoading(false);
      return;
    }
    if (!session || !supabase) {
      setRoles([]); setPermissions([]); setAccessLoading(false);
      return;
    }
    let current = true;
    setAccessLoading(true);
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("get_my_registry_access");
        if (!current) return;
        const access = !error && data && typeof data === "object" ? data as { roles?: unknown; permissions?: unknown } : {};
        setRoles(Array.isArray(access.roles) ? access.roles.filter((value): value is string => typeof value === "string") : []);
        setPermissions(Array.isArray(access.permissions) ? access.permissions.filter((value): value is string => typeof value === "string") : []);
      } catch {
        if (!current) return;
        setRoles([]);
        setPermissions([]);
      } finally {
        if (current) setAccessLoading(false);
      }
    })();
    return () => { current = false; };
  }, [isDemo, session]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!isDemo && !session) return;
    let lastActivity = Date.now();
    let timer = 0;
    const activity = () => { lastActivity = Date.now(); if (isDemo) sessionStorage.setItem(DEMO_SESSION_EXPIRES_KEY, String(lastActivity + IDLE_LIMIT_MS)); };
    const checkIdle = () => {
      const remaining = IDLE_LIMIT_MS - (Date.now() - lastActivity);
      if (remaining <= 0) {
        if (isDemo) {
          sessionStorage.removeItem(DEMO_SESSION_KEY);
          sessionStorage.removeItem(DEMO_SESSION_EXPIRES_KEY);
          setIsDemo(false);
        }
        if (session && supabase) void supabase.auth.signOut();
        return;
      }
      timer = window.setTimeout(checkIdle, remaining);
    };
    ["pointerdown", "keydown", "touchstart"].forEach((event) => window.addEventListener(event, activity, { passive: true }));
    timer = window.setTimeout(checkIdle, IDLE_LIMIT_MS);
    return () => {
      window.clearTimeout(timer);
      ["pointerdown", "keydown", "touchstart"].forEach((event) => window.removeEventListener(event, activity));
    };
  }, [isDemo, session]);

  async function signIn(email: string, password: string) {
    if (LOCAL_DEMO_ENABLED && email.trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD) {
      sessionStorage.setItem(DEMO_SESSION_KEY, "active");
      sessionStorage.setItem(DEMO_SESSION_EXPIRES_KEY, String(Date.now() + IDLE_LIMIT_MS));
      setIsDemo(true);
      return { error: null };
    }
    if (!supabase) {
      return { error: "Supabase is not configured. Use the development demo account shown below." };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }

  async function signOut() {
    if (isDemo) {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
      sessionStorage.removeItem(DEMO_SESSION_EXPIRES_KEY);
      setIsDemo(false);
    }
    if (supabase) await supabase.auth.signOut();
  }

  const user = isDemo ? { email: DEMO_EMAIL } : session?.user ?? null;
  return (
    <AuthContext.Provider value={{ user, session, loading, isDemo, roles, permissions, accessLoading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
