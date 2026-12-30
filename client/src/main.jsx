import React from "react";
import ReactDOM from "react-dom/client";
import {BrowserRouter} from "react-router-dom";
import {HelmetProvider} from "react-helmet-async";
import App from "./App";
import {AuthProvider} from "./context/AuthContext";
import {TPOProvider} from "./context/TPOContext";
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

ReactDOM.createRoot(document.getElementById("root")).render(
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
