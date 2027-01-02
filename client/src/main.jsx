import React from "react";
import ReactDOM from "react-dom/client";
import {BrowserRouter} from "react-router-dom";
import {HelmetProvider} from "react-helmet-async";
import App from "./App";
import {loadFeaturePage} from "./pages/loadFeaturePage";
import {AuthProvider} from "./context/AuthContext";
import {TPOProvider} from "./context/TPOContext";
import {authStorage} from "./utils/storage";
import {ErrorBoundary} from "./components/common";
import MetaPixelRouteTracker from "./components/common/MetaPixelRouteTracker";
import "./index.css";

// Import token debug utilities (only in development)
import "./utils/tokenDebug.js";

// The host's own redirect skips the "www" home page. Sign-in returns to the main address
// and needs what the tab stored there, so move visitors over before they start.
if (window.location.hostname === "www.smartnshine.in") {
  const {pathname, search, hash} = window.location;
  window.location.replace(`https://smartnshine.in${pathname}${search}${hash}`);
}

const googleFonts = document.getElementById("google-fonts-stylesheet");
if (googleFonts) googleFonts.media = "all";

// Remove sessions created by the old offline sign-in fallback before mounting providers.
if (authStorage.getToken() === "dev_offline_token") authStorage.clearAuth();

const root = document.getElementById("root");
const draw = () => ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <MetaPixelRouteTracker />
        <ErrorBoundary>
          <AuthProvider>
            <TPOProvider>
              <App />
            </TPOProvider>
          </AuthProvider>
        </ErrorBoundary>
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>
);

// Product pages and guides are already on screen. Keep them there until their code is ready.
if (root.dataset.page) loadFeaturePage().catch(() => {}).then(draw);
else draw();
