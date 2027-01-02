import {Link, useLocation} from "react-router-dom";
import {BlockableLink} from "@/components/auth";
import {
  House,
  FolderOpen,
  LayoutTemplate,
  WandSparkles,
  ScanSearch,
  Mail,
  LayoutDashboard,
  PanelsTopLeft,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  UserRound,
  BriefcaseBusiness,
  Gem,
  AudioLines,
  MessageCircleQuestion,
  History,
} from "lucide-react";
import {useAuth} from "@/context/AuthContext";
import Logo from "@/components/common/Logo";

const Sidebar = ({ isOpen, setIsOpen }) => {
  const location = useLocation();
  const {user} = useAuth();
  const isAdmin = user?.role === "admin";

  const navLinks = [
    {
      name: "Dashboard",
      path: "/dashboard",
      icon: LayoutDashboard,
      description: "Platform Command Center",
      requiresAuth: true,
    },
    {
      name: "My Resumes",
      path: "/my-resumes",
      icon: FolderOpen,
      description: "Manage your resumes",
      requiresAuth: true,
    },
    {
      name: "Templates",
      path: "/templates",
      icon: LayoutTemplate,
      description: "Browse templates",
    },
    {
      name: "AI Enhancer",
      path: "/upload",
      icon: WandSparkles,
      description: "Build resume with AI",
    },
    {
      name: "ATS Analyzer",
      path: "/ats-analyzer",
      icon: ScanSearch,
      description: "Check ATS compatibility",
    },
    {
      name: "AI Interview",
      path: "/interview",
      icon: AudioLines,
      description: "AI Mock Interview Studio",
      requiresAuth: true,
      badge: "NEW",
    },
    {
      name: "Interview History",
      path: "/interview/history",
      icon: History,
      description: "Past interviews & reports",
      requiresAuth: true,
    },
    {
      name: "Career Profile",
      path: "/career-profile",
      icon: BriefcaseBusiness,
      description: "Your master career info",
      requiresAuth: true,
      openNewTab: true,
    },
    {
      name: "Career Q&A",
      path: "/career-qa",
      icon: MessageCircleQuestion,
      description: "Personalized answer bank",
      requiresAuth: true,
      openNewTab: true,
    },
    {
      name: "Portfolios",
      path: "/portfolio",
      icon: PanelsTopLeft,
      description: "Manage portfolio websites",
      requiresAuth: true,
    },
    // Temporarily disabled - Advanced Analytics
    // {
    //   name: "Analytics",
    //   path: "/analytics",
    //   icon: TrendingUp,
    //   description: "Advanced insights",
    //   badge: "PRO",
    // },
    {
      name: "Profile",
      path: "/profile",
      icon: UserRound,
      description: "Profile & Subscription",
      requiresAuth: true,
    },
    {
      name: "Pricing",
      path: "/pricing",
      icon: Gem,
      description: "View Pricing",
    },
    {
      name: "Contact",
      path: "/contact",
      icon: Mail,
      description: "Get in touch",
    },
    {
      name: "Landing Page",
      path: "/",
      icon: House,
      description: "Explore Landing",
    },
  ];

  const isActivePath = (path) => {
    if (path === "/") return location.pathname === "/";
    if (path.startsWith("/#")) return false;
    return location.pathname === path;
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-xs"
          onClick={() => setIsOpen(false)}
        ></div>
      )}

      {/* Docked Static Sidebar (stick to screen left edge) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 h-screen transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]
          bg-white dark:bg-[#0c0c0e]
          border-r border-stone-200/80 dark:border-white/10
          shadow-xs dark:shadow-[1px_0_0_0_rgba(255,255,255,0.04)]
          ${
            isOpen
              ? "translate-x-0 w-64"
              : "-translate-x-full lg:translate-x-0 lg:w-20"
          }
        `}
      >
        <div className="flex flex-col h-full">
          {/* Logo Section */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-stone-200/80 dark:border-white/10 shrink-0">
            {/* Expanded Logo */}
            {isOpen ? (
              <>
                <Link
                  to={user ? "/dashboard" : "/"}
                  className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white group overflow-hidden"
                >
                  <Logo
                    className="w-8 h-8 object-contain group-hover:scale-105 transition-transform duration-200 flex-shrink-0"
                    alt="SmartNShine Logo"
                  />
                  <span className="leading-none font-black tracking-tight truncate">
                    SmartNShine
                  </span>
                </Link>

                {/* Toggle Button (Desktop) */}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-500 dark:text-gray-400 hover:text-stone-900 dark:hover:text-white transition-colors duration-150 flex-shrink-0 cursor-pointer"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </>
            ) : (
              /* Collapsed Header: centred logo; expand chip sits on the sidebar edge */
              <div className="w-full flex items-center justify-center">
                <Link
                  to={user ? "/dashboard" : "/"}
                  className="flex items-center justify-center rounded-xl hover:opacity-85 transition-opacity"
                  title="SmartNShine Dashboard"
                >
                  <Logo
                    className="w-9 h-9 object-contain"
                    alt="SmartNShine Logo"
                  />
                </Link>
                <button
                  type="button"
                  onClick={() => setIsOpen(true)}
                  className="hidden lg:flex absolute -right-3 top-5 z-10 w-6 h-6 rounded-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-white/15 text-zinc-500 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white shadow-sm items-center justify-center transition-colors cursor-pointer"
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 overflow-y-auto scrollbar-hide py-4 px-3 flex flex-col">
            <div className="space-y-1 flex-1">
              {/* Admin Panel Link */}
              {isAdmin && (
                <BlockableLink
                  to="/admin/dashboard"
                  onClick={() => setIsOpen(false)}
                  className={`group flex items-center gap-3 py-2.5 rounded-xl transition-all duration-200 ${
                    !isOpen ? "justify-center px-0" : "px-3"
                  } ${
                    location.pathname.startsWith("/admin")
                      ? "bg-stone-900/10 text-stone-900 dark:bg-white/10 dark:text-white font-semibold"
                      : "text-stone-600 dark:text-gray-400 hover:bg-stone-100/80 dark:hover:bg-zinc-800/80 hover:text-stone-900 dark:hover:text-white"
                  }`}
                  title={!isOpen ? "Admin Panel" : ""}
                >
                  <ShieldCheck
                    className={`w-5 h-5 flex-shrink-0 ${
                      location.pathname.startsWith("/admin")
                        ? ""
                        : "group-hover:scale-110 transition-transform duration-200"
                    }`}
                  />
                  {isOpen && (
                    <span className="font-medium text-sm">Admin Panel</span>
                  )}
                  {isOpen && location.pathname.startsWith("/admin") && (
                    <span className="ml-auto bg-stone-900/10 dark:bg-white/10 text-stone-900 dark:text-white text-xs px-2 py-0.5 rounded-full font-semibold">
                      Active
                    </span>
                  )}
                </BlockableLink>
              )}

              {/* Regular Navigation Links */}
              {navLinks.slice(0, -3).map((link) => {
                // Skip links that require auth when user is not logged in
                if (link.requiresAuth && !user) return null;

                const Icon = link.icon;
                const isActive = isActivePath(link.path);

                const linkClass = `group flex items-center gap-3 py-2.5 rounded-xl transition-all duration-200 ${
                  !isOpen ? "justify-center px-0" : "px-3"
                } ${
                  isActive
                    ? "bg-stone-900/10 text-stone-900 dark:bg-white/10 dark:text-white font-semibold"
                    : "text-stone-600 dark:text-gray-400 hover:bg-stone-100/80 dark:hover:bg-zinc-800/80 hover:text-stone-900 dark:hover:text-white"
                }`;

                const content = (
                  <>
                    <div className="relative flex items-center justify-center">
                      <Icon
                        className={`w-5 h-5 flex-shrink-0 ${
                          !isActive &&
                          "group-hover:scale-110 transition-transform duration-200"
                        }`}
                      />
                      {!isOpen && link.badge && (
                        <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 pointer-events-none">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-brand-500 ring-2 ring-white dark:ring-zinc-950"></span>
                        </span>
                      )}
                    </div>
                    {isOpen && (
                      <div className="flex-1 flex items-center justify-between">
                        <span className="font-medium text-sm">{link.name}</span>
                        {link.badge && (
                          <span className="relative inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-brand-500/15 via-rose-500/15 to-brand-500/15 text-brand-600 dark:text-brand-400 border border-brand-500/30 shadow-xs">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-80"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-brand-500"></span>
                            </span>
                            <span>{link.badge}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </>
                );

                return link.isHash ? (
                  <a
                    key={link.name}
                    href={link.path}
                    onClick={() => setIsOpen(false)}
                    className={linkClass}
                    title={!isOpen ? link.name : ""}
                  >
                    {content}
                  </a>
                ) : (
                  <BlockableLink
                    key={link.name}
                    to={link.path}
                    target={link.openNewTab ? "_blank" : undefined}
                    rel={link.openNewTab ? "noopener noreferrer" : undefined}
                    onClick={() => setIsOpen(false)}
                    className={linkClass}
                    title={!isOpen ? link.name : ""}
                  >
                    {content}
                  </BlockableLink>
                );
              })}
            </div>

            {/* Bottom Navigation Links (Profile, Pricing & Contact) */}
            <div className="space-y-1 mt-auto pt-2 border-t border-stone-200/80 dark:border-white/10">
              {navLinks.slice(-3).map((link) => {
                // Skip Profile link if user is not logged in
                if (link.requiresAuth && !user) return null;

                const Icon = link.icon;
                const isActive = isActivePath(link.path);

                const linkClass = `group flex items-center gap-3 py-2.5 rounded-xl transition-all duration-200 ${
                  !isOpen ? "justify-center px-0" : "px-3"
                } ${
                  isActive
                    ? "bg-stone-900/10 text-stone-900 dark:bg-white/10 dark:text-white font-semibold"
                    : "text-stone-600 dark:text-gray-400 hover:bg-stone-100/80 dark:hover:bg-zinc-800/80 hover:text-stone-900 dark:hover:text-white"
                }`;

                const content = (
                  <>
                    <Icon
                      className={`w-5 h-5 flex-shrink-0 ${!isActive &&
                        "group-hover:scale-110 transition-transform duration-200"
                        }`}
                    />
                    {isOpen && (
                      <div className="flex-1 flex items-center justify-between">
                        <span className="font-medium text-sm">{link.name}</span>
                        {link.badge && (
                          <span className="bg-stone-100 dark:bg-zinc-900 text-stone-700 dark:text-gray-300 text-xs px-2 py-0.5 rounded-full font-semibold">
                            {link.badge}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                );

                return (
                  <BlockableLink
                    key={link.name}
                    to={link.path}
                    onClick={() => setIsOpen(false)}
                    className={linkClass}
                    title={!isOpen ? link.name : ""}
                  >
                    {content}
                  </BlockableLink>
                );
              })}
            </div>
          </nav>

          {/* Footer */}
          <div className="border-t border-stone-200/80 dark:border-white/10 p-3 shrink-0">
            {isOpen ? (
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-stone-500 dark:text-gray-400 font-medium">
                  © {new Date().getFullYear()} SmartNShine
                </p>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="hidden lg:flex items-center justify-center p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="hidden lg:flex items-center justify-center w-full py-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-850 transition-colors cursor-pointer"
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
