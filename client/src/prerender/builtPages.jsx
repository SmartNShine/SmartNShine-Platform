// Pages drawn as plain HTML ahead of time. prerender-seo.mjs puts them in the built files, so visitors
// see them before the code has loaded. React then draws the real one in the same place.
import React from "react";
import {renderToString} from "react-dom/server";
import {HelmetProvider} from "react-helmet-async";
import {StaticRouter} from "react-router-dom";
import {AuthProvider} from "../context/AuthContext";
import {DarkModeProvider} from "../context/DarkModeContext";
import EvilChartsLandingMatrix from "../components/landing-v2/EvilChartsLandingMatrix";
import LandingNavbar from "../components/landing-v2/LandingNavbar";
import FeaturePage from "../pages/FeaturePage";

const draw = (path, page) =>
  renderToString(
    <HelmetProvider context={{}}>
      <StaticRouter location={path}>
        <AuthProvider>
          <DarkModeProvider>{page}</DarkModeProvider>
        </AuthProvider>
      </StaticRouter>
    </HelmetProvider>
  );

/** The home page's menu and hero, in dark, the default. Visitors who chose light wait for the code, as before. */
export const firstScreen = () =>
  draw("/", (
    <div className="hidden dark:block">
      <LandingNavbar />
      <EvilChartsLandingMatrix />
    </div>
  ));

/** A whole product page or guide. Its colours follow the visitor's theme. */
export const contentPage = (path) => draw(path, <FeaturePage path={path} />);
