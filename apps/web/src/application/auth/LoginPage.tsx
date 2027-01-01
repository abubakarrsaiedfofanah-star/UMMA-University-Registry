import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../services/auth/useAuth";
import { LOCAL_DEMO_ENABLED } from "../../services/auth/demo";
import { InstallAppButton } from "../../app/components/InstallAppButton";
import "./LoginPage.css";

const DEMO_EMAIL = "demo@umma.local";
const DEMO_PASSWORD = "umma-demo-2026";

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showEmail, setShowEmail] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const demoEnabled = LOCAL_DEMO_ENABLED;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await signIn(email, password);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    navigate("/app");
  }

  async function openDemo() {
    setBusy(true);
    setError("");
    const result = await signIn(DEMO_EMAIL, DEMO_PASSWORD);
    setBusy(false);
    if (result.error) { setError(result.error); return; }
    navigate("/app");
  }

  function fillDemoCredentials() {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setError("");
  }

  return (
    <main className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <img src={`${import.meta.env.BASE_URL}umma-logo.svg`} alt="Umma University logo" />
        <span className="eyebrow">PRIVATE ADMIN ACCESS</span>
        <h1>Registry admin sign in</h1>
        <p>Sign in with your authorised university administrator account.</p>
        {demoEnabled && <aside className="demo-credentials demo-entry" aria-label="Demo account"><div className="demo-heading"><strong>Want to explore first?</strong><span>Sample data · no real student records</span></div><button className="demo-open" type="button" disabled={busy} onClick={() => void openDemo()}>{busy ? "Opening demo…" : "Open demo dashboard"}</button><details><summary>Show demo sign-in details</summary><span>Email: <code>{DEMO_EMAIL}</code></span><span>Password: <code>{DEMO_PASSWORD}</code></span><button className="demo-fill" type="button" onClick={fillDemoCredentials}>Fill sign-in form</button></details></aside>}
        <label>Email address<span className="login-input-wrap"><input className={!showEmail ? "is-masked" : ""} type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /><button className="login-visibility-toggle" type="button" aria-label={showEmail ? "Hide email" : "Show email"} aria-pressed={!showEmail} onClick={() => setShowEmail((visible) => !visible)}>{showEmail ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
        <label>Password<span className="login-input-wrap"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button className="login-visibility-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button disabled={busy} type="submit">{busy ? "Signing in…" : "Sign in securely"}</button>
        <div className="login-install-row"><InstallAppButton /></div>
        <Link to="/">Back to Registry website</Link>
      </form>
    </main>
  );
}
