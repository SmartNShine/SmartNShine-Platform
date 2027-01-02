// The sample resumes shown in the home page display. capture.mjs turns each one into a picture.
import ReactDOM from "react-dom/client";
import {getCoreEngineeringTemplate} from "../../src/data/coreEngineeringTemplates.js";
import {getCareerExample} from "../../src/data/entcResumeData.js";
import {getResumeExampleForLayout} from "../../src/data/resumeExampleLayouts.js";
import {STANDARD_RESUME_EXAMPLE} from "../../src/data/standardResumeExample.js";
import "../../src/index.css";
import ClassicTemplate from "../../src/components/templates/ClassicTemplate";
import ExecutiveTemplate from "../../src/components/templates/ExecutiveTemplate";
import GitHubStyleTemplate from "../../src/components/templates/GitHubStyleTemplate";
import ImpactProTemplate from "../../src/components/templates/ImpactProTemplate";
import LatexAcademicTemplate from "../../src/components/templates/LatexAcademicTemplate";
import MinimalTemplate from "../../src/components/templates/MinimalTemplate";
import ModernTemplate from "../../src/components/templates/ModernTemplate";
import NordicSplitTemplate from "../../src/components/templates/NordicSplitTemplate";
import Professional2Template from "../../src/components/templates/Professional2Template";
import SiliconValleyTemplate from "../../src/components/templates/SiliconValleyTemplate";
import StrategicLeadershipTemplate from "../../src/components/templates/StrategicLeadershipTemplate";
import TechTemplate from "../../src/components/templates/TechTemplate";

// ============================================================================
// REAL ATS RESUME DATA
// ============================================================================
const fullResumeData1 = {
  name: "Alex Morgan",
  contact: {
    email: "alex.morgan@techmail.io",
    phone: "+1 (555) 349-2810",
    location: "San Francisco, CA",
    linkedin: "https://linkedin.com/in/alexmorgan-eng",
    github: "https://github.com/alexmorgan-dev",
    website: "https://alexmorgan.dev",
  },
  summary:
    "High-impact Senior Full Stack Engineer with 6+ years of specialized experience in distributed microservices, React 19 architecture, and ultra-high-throughput PostgreSQL databases. Proven track record of scaling high-availability enterprise applications handling over 10M daily transactions with 99.999% uptime.",
  experience: [
    {
      title: "Staff Software Engineer & Tech Lead",
      company: "CloudScale Technologies",
      location: "San Francisco, CA",
      startDate: "03/2022",
      endDate: "Present",
      current: true,
      bullets: [
        "Architected distributed event-driven microservices processing 4.2M daily API requests with 99.99% uptime SLA.",
        "Optimized PostgreSQL queries, indexing, and Redis cluster caching, slashing p99 latency from 340ms to 48ms.",
        "Led a cross-functional squad of 9 engineers and spearheaded zero-downtime migration to Kubernetes & AWS ECS.",
        "Engineered automated CI/CD deployment pipelines cutting staging-to-production deployment cycles by 65%.",
      ],
    },
    {
      title: "Senior Backend Systems Engineer",
      company: "Stripe Infrastructure",
      location: "San Francisco, CA",
      startDate: "06/2019",
      endDate: "02/2022",
      current: false,
      bullets: [
        "Built mission-critical payment webhook pipelines handling $14M monthly transactional throughput with zero data loss.",
        "Resolved connection concurrency bottlenecks using connection poolers and resilient asynchronous queue workers.",
        "Designed and published standardized internal REST & gRPC API schemas adopted across 14 internal product squads.",
      ],
    },
    {
      title: "Full Stack Software Developer",
      company: "Nexus Labs",
      location: "San Jose, CA",
      startDate: "08/2017",
      endDate: "05/2019",
      current: false,
      bullets: [
        "Developed responsive React and Node.js dashboards utilized by 85,000+ active enterprise business users.",
        "Implemented end-to-end OAuth2 authentication, RBAC authorization, and automated regression test coverage.",
      ],
    },
  ],
  education: [
    {
      degree: "B.S. in Computer Science & Engineering",
      institution: "University of California, Berkeley",
      graduationDate: "2017",
      gpa: "3.88 / 4.0",
    },
  ],
  skills: [
    {
      category: "Languages & Frameworks",
      items: ["TypeScript", "JavaScript (ES6+)", "Go", "Python", "React 19", "Next.js", "Node.js", "GraphQL"],
    },
    {
      category: "Cloud, DB & DevOps",
      items: ["PostgreSQL", "Redis", "Docker", "Kubernetes", "AWS (ECS, S3, RDS)", "Terraform", "Kafka", "Prometheus"],
    },
    {
      category: "Architecture & Practices",
      items: ["Distributed Systems", "Microservices", "CI/CD Pipelines", "System Design", "Agile Leadership"],
    },
  ],
  projects: [
    {
      name: "Distributed Raft Consensus Key-Value Store",
      bullets: ["Engineered fault-tolerant distributed key-value storage engine in Go with Raft consensus protocol and gRPC."],
      technologies: "Go, gRPC, Protobuf, Docker, Raft",
    },
    {
      name: "Real-Time Collaborative Code Editor",
      bullets: ["Built real-time web editor supporting multi-user simultaneous code synchronization using WebSockets and CRDTs."],
      technologies: "React 19, Node.js, WebSockets, Redis, PostgreSQL",
    },
  ],
  certifications: [
    {
      name: "AWS Certified Solutions Architect – Professional",
      issuer: "Amazon Web Services",
      date: "2023",
    },
    {
      name: "Certified Kubernetes Administrator (CKA)",
      issuer: "Linux Foundation / CNCF",
      date: "2022",
    },
  ],
  achievements: [
    "Published peer-reviewed paper on high-throughput distributed consensus architectures (IEEE 2023).",
    "1st Place Winner at Silicon Valley Hackathon 2022 out of 350+ competing developer teams.",
  ],
  customSections: [],
  selectedTheme: "navy",
  sectionOrder: ["summary", "skills", "experience", "education", "projects", "certifications"],
};

const fullResumeData2 = {
  name: "David Kumar",
  contact: {
    email: "david.kumar@cloudscale.net",
    phone: "+1 (555) 892-1049",
    location: "Austin, TX",
    linkedin: "https://linkedin.com/in/davidkumar-sre",
    github: "https://github.com/davidkumar",
    website: "https://davidkumar.io",
  },
  summary:
    "Senior Cloud & DevOps Architect with 5+ years of experience in multi-cloud Kubernetes governance, infrastructure as code (IaC) with Terraform, and enterprise Prometheus/Grafana observability platforms. Specialized in building zero-trust cloud infrastructure and high-resilience GitOps deployment pipelines.",
  experience: [
    {
      title: "Staff SRE & Infrastructure Lead",
      company: "Enterprise Cloud Systems",
      location: "Austin, TX",
      startDate: "01/2021",
      endDate: "Present",
      current: true,
      bullets: [
        "Architected multi-region Kubernetes clusters across AWS and GCP, maintaining 99.999% uptime across 450+ microservices.",
        "Automated Terraform infrastructure provisioning reducing cloud environment rollout from 3 days to 18 minutes.",
        "Implemented Datadog and Grafana alerting suites that cut mean time to resolution (MTTR) by 54% company-wide.",
        "Enforced zero-trust network policies and secrets rotation with HashiCorp Vault across all Kubernetes workloads.",
      ],
    },
    {
      title: "DevOps & Cloud Engineer",
      company: "Apex Fintech Solutions",
      location: "Austin, TX",
      startDate: "06/2018",
      endDate: "12/2020",
      current: false,
      bullets: [
        "Led containerization initiative for 30+ monolithic Java/Node services to Docker and orchestrated migration to EKS.",
        "Reduced monthly AWS cloud infrastructure spend by $38,000 through auto-scaling groups and Spot instance scheduling.",
      ],
    },
    {
      title: "Junior Cloud Engineer",
      company: "Austin Tech Works",
      location: "Austin, TX",
      startDate: "05/2017",
      endDate: "05/2018",
      current: false,
      bullets: [
        "Configured Linux bastion hosts, VPC subnets, and automated weekly backup retention workflows.",
      ],
    },
  ],
  education: [
    {
      degree: "B.Tech in Information Technology",
      institution: "University of Texas, Austin",
      graduationDate: "2017",
      gpa: "3.92 / 4.0",
    },
  ],
  skills: [
    {
      category: "Cloud & Container Platforms",
      items: ["Kubernetes", "Docker", "AWS (EKS, VPC, IAM)", "GCP (GKE)", "Terraform", "ArgoCD", "Helm", "Linux Kernel"],
    },
    {
      category: "Observability & Security",
      items: ["Prometheus", "Grafana", "Datadog", "HashiCorp Vault", "Istio Service Mesh", "OpenTelemetry"],
    },
    {
      category: "Automation & Languages",
      items: ["Python", "Go", "Bash / Shell", "GitHub Actions", "GitLab CI", "Ansible"],
    },
  ],
  projects: [
    {
      name: "Multi-Cloud Kubernetes GitOps Mesh",
      bullets: ["Automated zero-downtime GitOps pipeline across 450+ microservices with automated canary rollbacks."],
      technologies: "Kubernetes, Go, ArgoCD, Terraform, Helm",
    },
    {
      name: "Automated Cloud Cost Optimizer Bot",
      bullets: ["Developed an open-source Slack bot that scans underutilized cloud resources and triggers automated right-sizing."],
      technologies: "Python, AWS Lambda, Boto3, Slack API",
    },
  ],
  certifications: [
    {
      name: "Certified Kubernetes Administrator (CKA)",
      issuer: "Cloud Native Computing Foundation",
      date: "2023",
    },
    {
      name: "HashiCorp Certified: Terraform Associate",
      issuer: "HashiCorp",
      date: "2022",
    },
  ],
  achievements: [
    "Keynote speaker at Austin Cloud & DevOps Summit 2023 on resilient multi-region infrastructure.",
  ],
  customSections: [],
  selectedTheme: "cyan",
  sectionOrder: ["summary", "skills", "experience", "education", "projects", "certifications"],
};

const fullResumeData3 = { ...fullResumeData1, selectedTheme: "emerald" };
const fullResumeData4 = {
  ...fullResumeData1,
  name: "Sarah Chen",
  contact: { ...fullResumeData1.contact, email: "sarah.chen@leadtech.org", linkedin: "https://linkedin.com/in/sarahchen-exec" },
  selectedTheme: "purple",
};
const fullResumeData5 = {
  ...fullResumeData1,
  name: "Marcus Vance",
  contact: { ...fullResumeData1.contact, email: "marcus.vance@enterprise-lead.com", location: "New York, NY", linkedin: "https://linkedin.com/in/marcusvance-cto" },
  summary: "Distinguished Enterprise Technology Executive with 14+ years of cross-functional leadership spanning FinTech, distributed cloud scale, and AI enablement. Oversaw engineering organizations of 120+ developers with $80M annual P&L oversight.",
  selectedTheme: "charcoal",
};
const fullResumeData6 = {
  ...fullResumeData1,
  name: "Priya Sharma",
  contact: { ...fullResumeData1.contact, email: "priya.sharma@productlab.dev", location: "Seattle, WA", linkedin: "https://linkedin.com/in/priyasharma-dev" },
  summary: "Staff Product Frontend Engineer specializing in high-performance browser rendering, accessible design systems, and WebAssembly tooling. Shipped consumer experiences enjoyed by 22M+ monthly active users across mobile and web platforms.",
  selectedTheme: "slate",
};

const samples = {
  "silicon-valley": [SiliconValleyTemplate, STANDARD_RESUME_EXAMPLE],
  "latex-academic": [LatexAcademicTemplate, fullResumeData2],
  "nordic-split": [NordicSplitTemplate, fullResumeData4],
  "executive": [ExecutiveTemplate, fullResumeData5],
  "impact-pro": [ImpactProTemplate, fullResumeData3],
  "modern": [ModernTemplate, fullResumeData4],
  "minimal": [MinimalTemplate, fullResumeData6],
  "classic": [ClassicTemplate, STANDARD_RESUME_EXAMPLE],
  "tech": [TechTemplate, fullResumeData2],
  "githubstyle": [GitHubStyleTemplate, fullResumeData1],
  "strategic-leader": [StrategicLeadershipTemplate, fullResumeData5],
  "professional2": [Professional2Template, fullResumeData5],
};

window.sampleNames = Object.keys(samples);
const templateId = new URLSearchParams(window.location.search).get("name");
const [Template, data] = samples[templateId] ?? [];
if (Template) {
  const engineering = getCoreEngineeringTemplate(templateId);
  const example = engineering && getCareerExample(engineering.branches[0]);
  const resumeData = getResumeExampleForLayout(
    templateId,
    example ? {...example, selectedTheme: data.selectedTheme} : data
  );
  ReactDOM.createRoot(document.getElementById("root")).render(<Template resumeData={resumeData} isDarkMode={false} />);
}
