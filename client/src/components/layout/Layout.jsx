import {Outlet, useLocation} from "react-router-dom";
import {useState, useEffect, useCallback} from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import Footer from "./Footer";
import {PageTransition, SaleBanner} from "@/components/common";

const Layout = () => {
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

  const showGlobalFooter =
    !isFocusMode && (!isWorkspace || location.pathname === "/dashboard");

  return (
    <div
      className={`flex flex-col bg-[#f8f3eb] dark:bg-[#09090b] ${
        isFocusMode ? "h-dvh overflow-hidden" : "min-h-screen"
      }`}
    >
      {/* Sidebar - Suppressed in Fullscreen Focus Mode */}
      {!isFocusMode && (
        <Sidebar isOpen={isSidebarOpen} setIsOpen={handleSetSidebarOpen} />
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${
          isFocusMode
            ? "ml-0 min-h-0 overflow-hidden"
            : isSidebarOpen
            ? "lg:ml-64"
            : "lg:ml-20"
        }`}
      >
        {/* Fixed Top Navbar - Suppressed in Fullscreen Focus Mode */}
        {!isFocusMode && (
          <Navbar
            toggleSidebar={() => handleSetSidebarOpen()}
            isSidebarOpen={isSidebarOpen}
          />
        )}

        {/* Page Content: Starts below Navbar unless in full-screen Focus Mode */}
        <main
          className={`flex-1 w-full bg-[#f8f3eb] dark:bg-[#09090b] ${
            isFocusMode ? "min-h-0 overflow-hidden pt-0" : "pt-14 lg:pt-16"
          }`}
        >
          {!isWorkspace && !isFocusMode && <SaleBanner />}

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
