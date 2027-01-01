import {Outlet, useLocation} from "react-router-dom";
import {useState, useEffect, useCallback} from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import Footer from "./Footer";
import {PageTransition, SaleBanner} from "@/components/common";
import LandingNavbar from "@/components/landing-v2/LandingNavbar";
import {useAuth} from "@/context/AuthContext";

/** These belong to the public site, so they look like the landing pages for everyone, signed in or not. */
const PUBLIC_SITE = [
  "/templates",
  "/pricing",
  "/contact",
  "/privacy-policy",
  "/terms-and-conditions",
  "/refund-policy",
  "/shipping-policy",
];

/**
 * The frame around most pages: the landing menu and look for visitors and the public site, the dashboard
 * menu for the rest. The page itself stays in the same place in both, so signing in does not reset it.
 */
const Layout = () => {
  const {user} = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("smartnshine_sidebar_open");
      if (saved !== null) {
        return saved === "true";
      }
      return window.innerWidth >= 1024;
    }
    return false;
  });
  const [isFocusMode, setIsFocusMode] = useState(false);
  const location = useLocation();

  const handleSetSidebarOpen = useCallback((value) => {
    setIsSidebarOpen((prev) => {
      const next = typeof value === "boolean" ? value : !prev;
      if (typeof window !== "undefined" && window.innerWidth >= 1024) {
        localStorage.setItem("smartnshine_sidebar_open", String(next));
      }
      return next;
    });
  }, []);

  // Responsive sidebar handling with desktop persistence
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setIsSidebarOpen(false);
      } else {
        const saved = localStorage.getItem("smartnshine_sidebar_open");
        if (saved !== null) {
          setIsSidebarOpen(saved === "true");
        } else {
          setIsSidebarOpen(true);
        }
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isWorkspace = [
    "/dashboard",
    "/my-resumes",
    "/ats-analyzer",
    "/upload",
    "/github-import",
    "/career-profile",
    "/career-qa",
    "/portfolio",
    "/interview",
    "/editor",
    "/profile",
    "/subscription",
    "/payment",
  ].some((route) => location.pathname.startsWith(route));

  const isPublic =
    !isFocusMode && (!user || PUBLIC_SITE.includes(location.pathname.replace(/\/+$/, "")));
  const showGlobalFooter =
    !isFocusMode && (isPublic || !isWorkspace || location.pathname === "/dashboard");

  return (
    <div
      className={`flex flex-col bg-[#fafaf9] dark:bg-[#09090b] ${
        isFocusMode ? "h-dvh overflow-hidden" : "min-h-screen"
      } ${isPublic ? "overflow-x-clip font-scoutie" : ""}`}
    >
      {/* Sidebar - Suppressed in Fullscreen Focus Mode */}
      {!isFocusMode && !isPublic && (
        <Sidebar isOpen={isSidebarOpen} setIsOpen={handleSetSidebarOpen} />
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${
          isFocusMode
            ? "ml-0 min-h-0 overflow-hidden"
            : isPublic
            ? ""
            : isSidebarOpen
            ? "lg:ml-64"
            : "lg:ml-20"
        }`}
      >
        {isPublic && <SaleBanner />}
        {isPublic && <LandingNavbar />}

        {/* Fixed Top Navbar - Suppressed in Fullscreen Focus Mode */}
        {!isFocusMode && !isPublic && (
          <Navbar
            toggleSidebar={() => handleSetSidebarOpen()}
            isSidebarOpen={isSidebarOpen}
          />
        )}

        {/* Page Content: Starts below Navbar unless in full-screen Focus Mode */}
        <main
          className={`flex-1 w-full bg-[#fafaf9] dark:bg-[#09090b] ${
            isFocusMode
              ? "min-h-0 overflow-hidden pt-0"
              : isPublic
              ? "public-page relative pt-20 sm:pt-28"
              : "pt-14 lg:pt-16"
          }`}
        >
          {!isPublic && !isWorkspace && !isFocusMode && <SaleBanner />}

          <PageTransition key={location.pathname}>
            <Outlet context={{ isFocusMode, setIsFocusMode }} />
          </PageTransition>
        </main>

        {showGlobalFooter && <Footer />}
      </div>
    </div>
  );
};

export default Layout;
