import CareerSelect from "@/components/common/CareerSelect";
import {useState, useEffect, useCallback, useMemo} from "react";
import {
  getAllJobs,
  getJobCategories,
} from "@/utils/jobProfiles";
import {calculateJobSpecificScore} from "@/utils/jobSpecificScoring";
import {useToggle} from "@/hooks";
import {
  BriefcaseBusiness,
  ChevronDown,
  Lightbulb,
  CircleAlert,
  Zap,
  Info,
  Circle,
} from "lucide-react";

const JobSpecificScoreCard = ({resumeData, onUpdateField}) => {
  const [customTechStack, setCustomTechStack] = useState("");
  const [showCustomTech, toggleCustomTech] = useToggle(false);
  const [scoreData, setScoreData] = useState(null);
  const [isCalculating, , setIsCalculatingTrue, setIsCalculatingFalse] =
    useToggle(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showAllRecommendations, setShowAllRecommendations] = useState(false);

  // New state for cascading dropdowns
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedSubCategory, setSelectedSubCategory] = useState("");
  const [selectedExperienceLevel, setSelectedExperienceLevel] = useState("all");
  const [filteredJobs, setFilteredJobs] = useState([]);

  // Memoize to prevent recreation on every render
  const categories = useMemo(() => getJobCategories(), []);
  const allJobs = useMemo(() => getAllJobs(), []);

  // Get selected job from resumeData or default
  const selectedJob = resumeData?.targetJobRole || "";

  // Sub-categories for Engineering
  const engineeringSubCategories = [
    {value: "", label: "All Engineering Roles"},
    {value: "frontend", label: "Frontend Development"},
    {value: "backend", label: "Backend Development"},
    {value: "fullstack", label: "Full Stack Development"},
    {value: "mobile", label: "Mobile Development"},
    {value: "devops", label: "DevOps & Cloud"},
    {value: "database", label: "Database Engineering"},
    {value: "ai-ml", label: "AI & Machine Learning"},
    {value: "security", label: "Security Engineering"},
    {value: "embedded", label: "Embedded Systems & IoT"},
    {value: "entc", label: "Electronics and Telecommunication"},
    {value: "game", label: "Game Development"},
    {value: "blockchain", label: "Blockchain & Web3"},
    {value: "testing", label: "Testing & QA"},
  ];

  // Map job keys to subcategories
  const jobSubCategoryMap = useMemo(
    () => ({
    "electronics-engineer": "entc",
    "telecommunication-engineer": "entc",
    // Frontend - All Modern Frameworks
    "frontend-developer": "frontend",
    "react-developer": "frontend",
    "angular-developer": "frontend",
    "vue-developer": "frontend",
    "nextjs-developer": "frontend",
    "svelte-developer": "frontend",
    "remix-developer": "frontend",
    "solidjs-developer": "frontend",
    "ui-ux-engineer": "frontend",

    // Backend - All Frameworks & Languages
    "backend-developer": "backend",
    "nodejs-backend-developer": "backend",
    "python-backend-developer": "backend",
    "java-backend-developer": "backend",
    "dotnet-backend-developer": "backend",
    "php-backend-developer": "backend",
    "ruby-backend-developer": "backend",
    "go-backend-developer": "backend",
    "nestjs-developer": "backend",
    "fastapi-developer": "backend",
    "spring-boot-developer": "backend",
    "laravel-developer": "backend",
    "django-developer": "backend",
    "rails-developer": "backend",
    "express-developer": "backend",
    "graphql-developer": "backend",

    // Full Stack - All Stacks
    "fullstack-developer": "fullstack",
    "full-stack-developer": "fullstack",
    "mern-stack-developer": "fullstack",
    "mean-stack-developer": "fullstack",
    "python-fullstack-developer": "fullstack",
    "java-fullstack-developer": "fullstack",
    "lamp-stack-developer": "fullstack",
    "dotnet-fullstack-developer": "fullstack",
    "t3-stack-developer": "fullstack",
    "jamstack-developer": "fullstack",
    "serverless-developer": "fullstack",

    // Mobile - All Platforms
    "mobile-developer": "mobile",
    "ios-developer": "mobile",
    "android-developer": "mobile",
    "react-native-developer": "mobile",
    "flutter-developer": "mobile",
    "kotlin-developer": "mobile",
    "swiftui-developer": "mobile",
    "ionic-developer": "mobile",

    // DevOps & Cloud
    "devops-engineer": "devops",
    "cloud-engineer": "devops",
    "aws-devops-engineer": "devops",
    "azure-devops-engineer": "devops",
    "kubernetes-engineer": "devops",
    "terraform-engineer": "devops",
    sre: "devops",
    "platform-engineer": "devops",

    // Database
    "database-administrator": "database",
    "data-engineer": "database",
    "mongodb-developer": "database",
    "postgresql-developer": "database",
    "redis-developer": "database",

    // AI/ML
    "machine-learning-engineer": "ai-ml",
    "ai-engineer": "ai-ml",
    "data-scientist": "ai-ml",
    "nlp-engineer": "ai-ml",
    "computer-vision-engineer": "ai-ml",
    "mlops-engineer": "ai-ml",
    "deep-learning-engineer": "ai-ml",

    // Security
    "security-engineer": "security",
    "cybersecurity-analyst": "security",

    // Embedded & IoT
    "embedded-systems-engineer": "embedded",
    "iot-developer": "embedded",

    // Game Development
    "game-developer": "game",
    "unity-developer": "game",
    "unreal-developer": "game",
    "godot-developer": "game",

    // Blockchain
    "blockchain-developer": "blockchain",
    "web3-developer": "blockchain",

    // Testing & QA
    "test-automation-engineer": "testing",
    "qa-engineer": "testing",
    }),
    []
  );

  // Experience level options
  const experienceLevels = [
    {value: "all", label: "All Levels"},
    {value: "entry", label: "Entry Level (0-2 years)"},
    {value: "junior", label: "Junior (1-3 years)"},
    {value: "mid", label: "Mid-Level (3-5 years)"},
    {value: "senior", label: "Senior (5-8 years)"},
    {value: "lead", label: "Lead/Staff (8+ years)"},
    {value: "principal", label: "Principal/Architect (10+ years)"},
  ];

  // Initialize category based on selected job
  useEffect(() => {
    if (selectedJob && !selectedCategory) {
      const jobProfile = allJobs.find((job) => job.key === selectedJob);
      if (jobProfile) {
        setSelectedCategory(jobProfile.category);

        // If Engineering job, set the subcategory
        if (
          jobProfile.category === "Engineering" &&
          jobSubCategoryMap[selectedJob]
        ) {
          setSelectedSubCategory(jobSubCategoryMap[selectedJob]);
        }
      }
    }
  }, [selectedJob, allJobs, selectedCategory, jobSubCategoryMap]);

  // Filter jobs based on selected category, subcategory, and experience level
  useEffect(() => {
    let jobs = allJobs;

    if (selectedCategory) {
      jobs = jobs.filter((job) => job.category === selectedCategory);

      // Apply subcategory filter for Engineering roles
      if (selectedCategory === "Engineering" && selectedSubCategory) {
        jobs = jobs.filter(
          (job) => selectedSubCategory === "entc" ? job.branch === "entc" : jobSubCategoryMap[job.key] === selectedSubCategory
        );
      }
    }

    // Future: Can add experience level filtering logic here
    // For now, show all jobs in category

    setFilteredJobs(jobs);
  }, [
    selectedCategory,
    selectedSubCategory,
    selectedExperienceLevel,
    allJobs,
    jobSubCategoryMap,
  ]);

  // Calculate score when job or tech stack changes
  const calculateScore = useCallback(() => {
    if (!resumeData) return;

    setIsCalculatingTrue();

    // For predefined jobs, use the normal calculation
    const techArray = customTechStack
      .split(",")
      .map((tech) => tech.trim())
      .filter((tech) => tech.length > 0);

    try {
      const result = calculateJobSpecificScore(
        resumeData,
        selectedJob,
        techArray
      );
      setScoreData(result);
      setIsCalculatingFalse();
    } catch (error) {
      console.error("Error calculating score:", error);
      // Fallback to zero score if calculation fails
      setScoreData({
        totalScore: 0,
        breakdown: {
          technical: {score: 0, matched: [], missing: []},
          experience: {score: 0},
          projects: {score: 0},
          education: {score: 0},
        },
        jobProfile: {label: "Error"},
        recommendations: [],
        matchedSkills: [],
        missingSkills: [],
        level: {
          label: "Error",
          description: "Unable to calculate score",
          color: "red",
        },
      });
      setIsCalculatingFalse();
    }
  }, [
    resumeData,
    selectedJob,
    customTechStack,
    setIsCalculatingTrue,
    setIsCalculatingFalse,
  ]);

  // Calculate on mount and when dependencies change
  useEffect(() => {
    calculateScore();
  }, [calculateScore]);

  if (!resumeData) return null;

  const handleJobChange = (newJob) => {
    if (onUpdateField) {
      onUpdateField("targetJobRole", newJob);
    }
  };

  const handleCustomTechStackChange = (value) => {
    setCustomTechStack(value);
    // Score will recalculate automatically via useEffect
  };

  const getScoreColor = (score) => {
    if (score >= 90) return "text-green-600 dark:text-green-400";
    if (score >= 75) return "text-blue-600 dark:text-blue-400";
    if (score >= 60) return "text-yellow-600 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  };

  const getProgressColor = (score) => {
    if (score >= 90) return "#10b981";
    if (score >= 75) return "#3b82f6";
    if (score >= 60) return "#f59e0b";
    return "#ef4444";
  };

  return (
    <div className="card p-4 sm:p-5 space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-1 flex items-center gap-2">
            <BriefcaseBusiness className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            Resume Quality & Role Readiness
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Estimated readiness using your selected role. Add a job description in ATS Analyzer for a specific compatibility review.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 font-medium"
        >
          {showDetails ? "Hide Details" : "Show Details"}
        </button>
      </div>

      {/* Job Selection */}
      <div className="space-y-4">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          Target Job Selection
        </label>

        {/* Category Dropdown */}
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
            1. Job Category
          </label>
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setSelectedSubCategory(""); // Reset subcategory when category changes
            }}
            className="input-field"
          >
            <option value="">All Categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        {/* Engineering Sub-Category Dropdown (only shown for Engineering) */}
        {selectedCategory === "Engineering" && (
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
              2. Engineering Specialization
            </label>
            <select
              value={selectedSubCategory}
              onChange={(e) => setSelectedSubCategory(e.target.value)}
              className="input-field"
            >
              {engineeringSubCategories.map((subCat) => (
                <option key={subCat.value} value={subCat.value}>
                  {subCat.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Experience Level Dropdown */}
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
            {selectedCategory === "Engineering" ? "3" : "2"}. Experience Level
          </label>
          <select
            value={selectedExperienceLevel}
            onChange={(e) => setSelectedExperienceLevel(e.target.value)}
            className="input-field"
          >
            {experienceLevels.map((level) => (
              <option key={level.value} value={level.value}>
                {level.label}
              </option>
            ))}
          </select>
        </div>

        {/* Job Role Dropdown (Filtered) */}
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
            {selectedCategory === "Engineering" ? "4" : "3"}. Specific Job Role
            {(selectedCategory || selectedSubCategory) && (
              <span className="ml-2 text-xs text-primary-600 dark:text-primary-400">
                ({filteredJobs.length}{" "}
                {filteredJobs.length === 1 ? "role" : "roles"}
                {selectedSubCategory &&
                  ` in ${
                    engineeringSubCategories.find(
                      (sc) => sc.value === selectedSubCategory
                    )?.label
                  }`}
                {!selectedSubCategory &&
                  selectedCategory &&
                  ` in ${selectedCategory}`}
                )
              </span>
            )}
          </label>
          <CareerSelect label="Target role for readiness review" roles={(selectedCategory ? filteredJobs : allJobs).map((job) => ({ id: job.key, name: job.label }))} selectedRole={selectedJob} onSelect={handleJobChange} />
        </div>

        {/* Helper Text */}
        <div className="p-3 bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-lg">
          <p className="text-xs text-gray-700 dark:text-gray-300 flex items-start gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 mt-0.5 text-primary-600 dark:text-primary-400" />
            <span>
              <strong>Tip:</strong>{" "}
            {selectedCategory === "Engineering"
              ? "Select Engineering specialization to see focused roles (e.g., Frontend, Backend, Full Stack)"
              : "Select a category first to narrow down job roles, then choose your experience level for better matching"}
            </span>
          </p>
        </div>

        {/* Additional role requirements */}
        <div>
          <button
            onClick={toggleCustomTech}
            className="text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 inline-flex items-center gap-1"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showCustomTech ? "rotate-180" : ""}`}
            />
            {showCustomTech ? "Hide" : "Add"} Additional role requirements
          </button>

          {showCustomTech && (
            <div className="mt-2">
              <input
                type="text"
                value={customTechStack}
                onChange={(e) => handleCustomTechStackChange(e.target.value)}
                placeholder="e.g., React, Node.js, MongoDB (comma-separated)"
                className="input-field text-sm"
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Add specific technologies from the job description
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Score Display */}
      {isCalculating ? (
        <div className="flex flex-col items-center justify-center p-10 space-y-3">
          <svg
            className="animate-spin h-12 w-12 text-primary-600 dark:text-primary-400"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Calculating your job match score...
          </p>
        </div>
      ) : (
        scoreData &&
        scoreData.breakdown && (
          <div className="space-y-4">
            {(() => {
              const visibleRecommendations = showAllRecommendations
                ? scoreData.recommendations
                : scoreData.recommendations.slice(0, 5);

              return (
                <>
            {/* Main Score Circle */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 bg-gray-50 dark:bg-zinc-900 rounded-lg border border-gray-200 dark:border-zinc-800">
              <div className="relative">
                <svg className="w-28 h-28 transform -rotate-90">
                  <circle
                    cx="56"
                    cy="56"
                    r="48"
                    stroke="#e5e7eb"
                    strokeWidth="8"
                    fill="none"
                    className="dark:stroke-gray-700"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r="48"
                    stroke={getProgressColor(scoreData.totalScore)}
                    strokeWidth="8"
                    fill="none"
                    strokeDasharray={`${
                      (scoreData.totalScore / 100) * 301.59
                    } 301.59`}
                    strokeLinecap="round"
                    className="transition-all duration-1000"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className={`text-3xl font-bold ${getScoreColor(
                      scoreData.totalScore
                    )}`}
                  >
                    {scoreData.totalScore}
                  </span>
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    / 100
                  </span>
                </div>
              </div>

              <div className="flex-1">
                <div
                  className={`inline-block px-3 py-1 rounded-full text-sm font-semibold mb-2 ${
                    scoreData.level.color === "green"
                      ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                      : scoreData.level.color === "blue"
                        ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                        : scoreData.level.color === "yellow"
                          ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400"
                          : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                  }`}
                >
                  {scoreData.level.label}
                </div>
                <p className="text-sm text-gray-700 dark:text-gray-300 mb-3">
                  {scoreData.level.description}
                </p>
                <div className="text-xs text-gray-600 dark:text-gray-400">
                  <div className="mb-1">
                    <span className="font-semibold">Skills Match:</span>{" "}
                    {scoreData.matchedSkills.length}/
                    {scoreData.matchedSkills.length +
                      scoreData.missingSkills.length}
                  </div>
                  <div>
                    <span className="font-semibold">Job:</span>{" "}
                    {scoreData.jobProfile.label}
                  </div>
                </div>
              </div>
            </div>

            {showDetails && (
              <>
            {/* Detailed Breakdown */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Score Breakdown
                </h4>
                <button
                  type="button"
                  onClick={() => setShowBreakdown((prev) => !prev)}
                  className="text-xs text-primary-600 dark:text-primary-400 font-medium"
                >
                  {showBreakdown ? "Collapse" : "Expand"}
                </button>
              </div>

              {showBreakdown && <div className="space-y-3">
                {/* Technical Score */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                      Technical Skills
                      {scoreData.jobProfile?.weights?.technical &&
                        ` (${Math.round(
                          scoreData.jobProfile.weights.technical * 100
                        )}% weight)`}
                    </span>
                    <span className="text-xs font-semibold dark:text-gray-300">
                      {scoreData.breakdown?.technical?.score || 0}/100
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div
                      className="h-2 rounded-full transition-all duration-500"
                      style={{
                        width: `${scoreData.breakdown.technical.score}%`,
                        backgroundColor: getProgressColor(
                          scoreData.breakdown.technical.score
                        ),
                      }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {scoreData.breakdown.technical.details}
                  </p>
                </div>

                {/* Experience Score */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                      Experience
                      {scoreData.jobProfile?.weights?.experience &&
                        ` (${Math.round(
                          scoreData.jobProfile.weights.experience * 100
                        )}% weight)`}
                    </span>
                    <span className="text-xs font-semibold dark:text-gray-300">
                      {scoreData.breakdown?.experience?.score || 0}/100
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div
                      className="h-2 rounded-full transition-all duration-500"
                      style={{
                        width: `${scoreData.breakdown.experience.score}%`,
                        backgroundColor: getProgressColor(
                          scoreData.breakdown.experience.score
                        ),
                      }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {scoreData.breakdown.experience.details}
                  </p>
                </div>

                {/* Projects Score */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                      Projects
                      {scoreData.jobProfile?.weights?.projects &&
                        ` (${Math.round(
                          scoreData.jobProfile.weights.projects * 100
                        )}% weight)`}
                    </span>
                    <span className="text-xs font-semibold dark:text-gray-300">
                      {scoreData.breakdown?.projects?.score || 0}/100
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div
                      className="h-2 rounded-full transition-all duration-500"
                      style={{
                        width: `${scoreData.breakdown.projects.score}%`,
                        backgroundColor: getProgressColor(
                          scoreData.breakdown.projects.score
                        ),
                      }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {scoreData.breakdown.projects.details}
                  </p>
                </div>

                {/* Education Score */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                      Education
                      {scoreData.jobProfile?.weights?.education &&
                        ` (${Math.round(
                          scoreData.jobProfile.weights.education * 100
                        )}% weight)`}
                    </span>
                    <span className="text-xs font-semibold dark:text-gray-300">
                      {scoreData.breakdown?.education?.score || 0}/100
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div
                      className="h-2 rounded-full transition-all duration-500"
                      style={{
                        width: `${scoreData.breakdown.education.score}%`,
                        backgroundColor: getProgressColor(
                          scoreData.breakdown.education.score
                        ),
                      }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {scoreData.breakdown.education.details}
                  </p>
                </div>
              </div>}
            </div>

            {/* Top Recommendations */}
            {scoreData.recommendations.length > 0 && (
              <div className="border-t dark:border-gray-700 pt-4">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-primary-600 dark:text-primary-400" />
                  Top Recommendations for This Role
                </h4>
                <div className="space-y-2">
                  {visibleRecommendations.map((rec, index) => (
                    <div
                      key={index}
                      className={`p-3 rounded-lg text-sm ${
                        rec.priority === "high"
                          ? "bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800"
                          : rec.priority === "medium"
                            ? "bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800"
                            : "bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`font-bold ${
                            rec.priority === "high"
                              ? "text-red-600 dark:text-red-400"
                              : rec.priority === "medium"
                                ? "text-yellow-600 dark:text-yellow-400"
                                : "text-blue-600 dark:text-blue-400"
                          }`}
                        >
                          {rec.priority === "high" ? (
                            <CircleAlert className="w-4 h-4" />
                          ) : rec.priority === "medium" ? (
                            <Zap className="w-4 h-4" />
                          ) : (
                            <Info className="w-4 h-4" />
                          )}
                        </span>
                        <div className="flex-1">
                          <p className="font-medium text-gray-900 dark:text-gray-100 mb-1">
                            {rec.category}
                          </p>
                          <p className="text-gray-700 dark:text-gray-300 mb-1">
                            {rec.message}
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-400">
                            Impact: {rec.impact}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {scoreData.recommendations.length > 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      setShowAllRecommendations((prev) => !prev)
                    }
                    className="mt-2 text-xs font-medium text-primary-600 dark:text-primary-400"
                  >
                    {showAllRecommendations
                      ? "Show fewer recommendations"
                      : `Show all ${scoreData.recommendations.length} recommendations`}
                  </button>
                )}
              </div>
            )}

            {/* Missing Skills */}
            {scoreData.missingSkills.length > 0 && (
              <div className="border-t dark:border-gray-700 pt-4">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2 flex items-center gap-2">
                  <Circle className="w-3 h-3 text-primary-600 dark:text-primary-400 fill-current" />
                  Missing Skills for This Role
                </h4>
                <div className="flex flex-wrap gap-2">
                  {scoreData.missingSkills.slice(0, 15).map((skill, index) => (
                    <span
                      key={index}
                      className="px-2 py-1 text-xs bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded border border-gray-300 dark:border-gray-600"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}
              </>
            )}
                </>
              );
            })()}
          </div>
        )
      )}
    </div>
  );
};

export default JobSpecificScoreCard;
