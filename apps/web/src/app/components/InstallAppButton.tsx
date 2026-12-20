import { useEffect, useState } from "react";
import { Check, Download, X } from "lucide-react";
import "./InstallAppButton.css";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function InstallAppButton() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); };
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const onDisplayModeChange = () => setInstalled(isStandalone());
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    displayMode.addEventListener("change", onDisplayModeChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      displayMode.removeEventListener("change", onDisplayModeChange);
    };
  }, []);

  useEffect(() => {
    if (!showHelp) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setShowHelp(false); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [showHelp]);

  async function install() {
    if (!installEvent) { setShowHelp(true); return; }
    const promptEvent = installEvent;
    await promptEvent.prompt();
    const result = await promptEvent.userChoice;
    setInstallEvent(null);
    if (result.outcome === "accepted") setInstalled(true);
  }

  const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  return <>
    <button className="install-app-button" type="button" onClick={() => void install()} disabled={installed}>
      {installed ? <Check size={16} /> : <Download size={16} />}{installed ? "Installed" : "Install app"}
    </button>
    {showHelp && <div className="install-help-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowHelp(false); }}>
      <section className="install-help-dialog" role="dialog" aria-modal="true" aria-labelledby="install-help-title">
        <button className="install-help-close" type="button" aria-label="Close installation help" onClick={() => setShowHelp(false)}><X size={18} /></button>
        <span className="install-help-icon"><Download size={22} /></span>
        <h2 id="install-help-title">Install UMMA Registry</h2>
        <p>{isAppleMobile ? "In Safari, tap Share, then choose Add to Home Screen and tap Add." : "Open your browser menu and choose Install app or Add to Home screen. In Chrome or Edge, you can also use the install icon beside the address bar."}</p>
        <p className="install-help-note">The live website must use HTTPS for installation; localhost works for testing. Registry records still require an internet connection.</p>
        <button className="install-help-done" type="button" onClick={() => setShowHelp(false)}>Done</button>
      </section>
    </div>}
  </>;
}
