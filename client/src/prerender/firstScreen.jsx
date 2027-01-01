// The home page's menu and hero as plain HTML. prerender-seo.mjs puts it in the built page, so visitors
// see the first screen before the code has loaded. React then draws the real one in its place.
import React from "react";
import {renderToString} from "react-dom/server";
import {StaticRouter} from "react-router-dom";
import {AuthProvider} from "../context/AuthContext";
import {DarkModeProvider} from "../context/DarkModeContext";
import EvilChartsLandingMatrix from "../components/landing-v2/EvilChartsLandingMatrix";
import LandingNavbar from "../components/landing-v2/LandingNavbar";

export const firstScreen = () =>
  renderToString(
    <StaticRouter location="/">
      <AuthProvider>
        <DarkModeProvider>
          {/* Drawn in dark, the default. Visitors who chose light wait for the code, as before. */}
          <div className="hidden dark:block">
            <LandingNavbar />
            <EvilChartsLandingMatrix />
          </div>
        </DarkModeProvider>
      </AuthProvider>
    </StaticRouter>
  );
