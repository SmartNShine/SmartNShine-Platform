import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import SEO from "@/components/common/SEO";
import SharingCard from "@/components/offer/SharingCard";
import FirstResume from "@/components/dashboard/FirstResume";
import { resumeAPI } from "@/api/api";
import { portfolioAPI } from "@/api/portfolio.api";
import careerAPI from "@/api/career.api";
import toast from "react-hot-toast";
import {
  Globe2,
  Mic,
  FileText,
  Target,
  ExternalLink,
  Copy,
  Plus,
  ChevronRight,
} from "lucide-react";

const btnPrimary =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 border border-zinc-950/80 dark:border-zinc-300 transition-colors";
const btnSecondary =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-base font-medium bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors";
const btnSmPrimary =
  "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 border border-zinc-800 dark:border-zinc-300 transition-colors";
const btnSmSecondary =
  "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors";

export default function DashboardOverview() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [isNew, setIsNew] = useState(false); // nothing made yet, so one clear first step instead of empty panels
  const [resumes, setResumes] = useState([]);
  const [portfolios, setPortfolios] = useState([]);
  const [profileData, setProfileData] = useState(null);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [resumesRes, portfoliosRes, profileRes] =
        await Promise.allSettled([
          resumeAPI.list(),
          portfolioAPI.list(),
          careerAPI.getProfile(),
        ]);

      setIsNew(
        resumesRes.status === "fulfilled" && !resumesRes.value?.data?.resumes?.length &&
        portfoliosRes.status === "fulfilled" && !portfoliosRes.value?.data?.portfolios?.length
      );
      if (resumesRes.status === "fulfilled") {
        setResumes(resumesRes.value?.data?.resumes || []);
      }
      if (portfoliosRes.status === "fulfilled") {
        setPortfolios(portfoliosRes.value?.data?.portfolios || []);
      }
      if (profileRes.status === "fulfilled") {
        setProfileData(profileRes.value?.data || null);
      }
    } catch (err) {
      console.error("Dashboard fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  const primaryPortfolio = portfolios[0] || null;
  const profileCompleteness =
    profileData?.completeness?.totalScore ||
    (profileData?.profile ? 70 : 25);

  const handleCopyPortfolioUrl = async (slug) => {
    const url = `${window.location.origin}/u/${slug}`;
    await navigator.clipboard.writeText(url);
    toast.success("Portfolio link copied", {
      icon: <Check className="w-4 h-4 text-emerald-500" />,
      duration: 2000,
    });
  };

  const displayName =
    user?.firstName ||
    user?.name ||
    user?.email?.split("@")[0] ||
    "there";

  const seo = (
    <SEO
      title="Dashboard | SmartNShine"
      description="Unified career dashboard for resumes, developer portfolios, and career assets."
      noindex={true}
    />
  );

  if (loading || isNew) {
    return (
      <div className="min-h-[70vh] text-zinc-900 dark:text-zinc-100 font-sans">
        {seo}
        <div className="mx-auto w-full max-w-[1480px] px-4 lg:px-8 xl:px-10 py-8 xl:py-10 space-y-8 xl:space-y-10">
          {loading ? (
            <p role="status" className="py-24 text-center text-base text-zinc-500 dark:text-zinc-400">Loading your dashboard…</p>
          ) : (
            <>
              <FirstResume user={user} />
              <SharingCard onlyWhenAsked className="mx-auto max-w-4xl" />
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-zinc-900 dark:text-zinc-100 font-sans">
      {seo}

      <div className="mx-auto w-full max-w-[1480px] px-4 lg:px-8 xl:px-10 py-8 xl:py-10 space-y-8 xl:space-y-10">

        <div className="flex flex-wrap items-center justify-between gap-5">
          <h1 className="text-3xl font-bold tracking-tight break-words min-w-0">
            Welcome back, {displayName}
            {user?.isPro && <span className="ml-3 text-base text-brand-600 dark:text-brand-400">Pro</span>}
          </h1>
          <Link to="/templates" className={btnPrimary}>
            <Plus size={20} /> Create resume
          </Link>
        </div>
        <SharingCard onlyWhenAsked />
        <div className="grid xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-8 2xl:gap-10">
          <section className="min-w-0 space-y-5 xl:space-y-6">
            <div className="flex flex-wrap gap-3 items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-semibold text-zinc-900 dark:text-white">
                  Recent Resumes
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Link to="/ats-analyzer" className="inline-flex items-center gap-2 hover:underline">
                  <Target size={18} className="text-brand-500" aria-hidden="true" />
                  ATS check
                </Link>
                <Link
                  to="/my-resumes"
                  className="text-sm font-semibold text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-0.5"
                >
                  <span>View all ({resumes.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950 divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-hidden shadow-xs">
              {resumes.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <FileText className="w-8 h-8 text-brand-600 mx-auto" />
                  <p className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
                    No resumes created yet
                  </p>
                  <p className="text-sm text-zinc-500 max-w-sm mx-auto">
                    Choose from 16 ATS templates to generate your first job-winning resume.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link to="/upload" className={btnSmPrimary}>Upload my resume</Link>
                    <Link to="/templates" className={btnSmSecondary}>Browse templates</Link>
                  </div>
                </div>
              ) : (
                resumes.slice(0, 4).map((resume) => {
                  const title =
                    resume.resumeTitle ||
                    resume.name ||
                    resume.personalInfo?.fullName ||
                    "Untitled Resume";
                  const updatedAt = resume.updatedAt
                    ? new Date(resume.updatedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })
                    : "Recently";

                  return (
                    <div
                      key={resume._id}
                      className="px-3 sm:px-5 xl:px-6 py-4 xl:py-[18px] flex items-center gap-3 sm:gap-5 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-lg font-semibold">{title}</p>
                        <p className="text-base text-zinc-600 dark:text-zinc-400">
                          <span className="capitalize">{(resume.templateId || "Classic").replace(/-/g, " ")}</span>
                          <span className="hidden sm:inline"> · </span>
                          <span className="block sm:inline">Edited {updatedAt}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            navigate("/editor", {
                              state: { resumeData: resume, fromDashboard: true },
                            });
                          }}
                          className={btnSmSecondary}
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-5 sm:p-6">
              <h2 className="flex items-center gap-3 text-xl font-semibold">
                <Mic className="text-brand-500" aria-hidden="true" />
                Practice an interview
              </h2>
              <p className="mt-2 text-zinc-600 dark:text-zinc-300">
                Choose a role and answer questions out loud.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Link to="/interview" className={btnPrimary}>Start mock interview</Link>
                <Link to="/interview/history" className="inline-flex items-center gap-1 hover:underline">
                  Interview history <ChevronRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </section>
          </section>
          <aside className="min-w-0 space-y-5 xl:space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Portfolio</h2>
              <Link to="/portfolio" className="text-brand-700 dark:text-brand-400 hover:underline">Manage</Link>
            </div>

              <div className="p-5 xl:p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-4 xl:space-y-6 shadow-xs">
                {primaryPortfolio ? (
                  <>

                    <div>
                      <p className="text-lg font-semibold break-words">{primaryPortfolio.title || "My portfolio"}</p>
                      <p className="text-zinc-600 dark:text-zinc-400">{primaryPortfolio.isPublished ? "Published" : "Draft"}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3 py-2 xl:py-3 border-y border-zinc-100 dark:border-zinc-800 text-center">
                      <div>
                        <span className="text-sm text-zinc-500 block">Total Views</span>
                        <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                          {primaryPortfolio.analytics?.totalViews || 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-sm text-zinc-500 block">Downloads</span>
                        <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                          {primaryPortfolio.analytics?.resumeDownloads || 0}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyPortfolioUrl(primaryPortfolio.slug)}
                        className={btnSmSecondary}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </button>

                      <a
                        href={`/u/${primaryPortfolio.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className={btnSmSecondary}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View</span>
                      </a>

                      <Link
                        to={`/portfolio/${primaryPortfolio._id}/edit`}
                        className={btnSmSecondary}
                      >
                        Edit
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-4 space-y-2">
                    <Globe2 className="w-6 h-6 text-brand-600 mx-auto" />
                    <p className="text-sm text-zinc-500">
                      Deploy your own personal portfolio website in minutes.
                    </p>
                    <Link
                      to="/portfolio/new"
                      className="inline-flex items-center gap-1 text-sm font-bold text-brand-700 dark:text-brand-400 hover:underline pt-1"
                    >
                      <span>Create Portfolio Website →</span>
                    </Link>
                  </div>
                )}
              </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <Link to="/career-profile" className="block pb-5 xl:pb-6 hover:underline">
                <div className="flex justify-between items-center gap-2">
                  <h2 className="text-lg font-semibold">Career profile</h2>
                  <span>{profileCompleteness}% complete</span>
                </div>
                <progress aria-label="Career profile completion" className="w-full h-2 accent-orange-500" value={profileCompleteness} max="100" />
              </Link>
              <Link to="/career-qa" className="flex items-center justify-between gap-3 pt-5 xl:pt-6 hover:underline">
                <div>
                  <h2 className="text-lg font-semibold">Career Q&A</h2>
                  <p className="text-zinc-600 dark:text-zinc-400">Practice interview answers using your profile.</p>
                </div>
                <ChevronRight className="shrink-0" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
