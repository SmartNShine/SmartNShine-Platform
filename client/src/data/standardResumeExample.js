// Fictional general-purpose resume used when no branch is selected.
export const STANDARD_RESUME_EXAMPLE = {
  name: "Alex Morgan",
  title: "Senior Full-Stack Architect & AI Systems Engineer",
  headline: "Senior Full-Stack Architect & AI Systems Engineer",
  targetRole: "Senior Full-Stack Architect & AI Systems Engineer",
  email: "alex.morgan@stanford.edu",
  phone: "+1 (415) 890-2341",
  location: "San Francisco, CA",
  website: "https://alexmorgan.dev",
  linkedin: "https://linkedin.com/in/alexmorgan",
  github: "https://github.com/alexmorgan",
  personalInfo: {
    fullName: "Alex Morgan",
    email: "alex.morgan@stanford.edu",
    phone: "+1 (415) 890-2341",
    location: "San Francisco, CA",
    title: "Senior Full-Stack Architect & AI Systems Engineer",
    website: "https://alexmorgan.dev",
    linkedin: "https://linkedin.com/in/alexmorgan",
    github: "https://github.com/alexmorgan",
  },
  contact: {
    email: "alex.morgan@stanford.edu",
    phone: "+1 (415) 890-2341",
    location: "San Francisco, CA",
    website: "https://alexmorgan.dev",
    linkedin: "https://linkedin.com/in/alexmorgan",
    github: "https://github.com/alexmorgan",
  },
  summary:
    "Engineering leader with 7+ years of experience architecting high-scale distributed cloud systems, modern web apps, and enterprise AI workflows. Scaled platform infrastructure to 2M+ active users, reduced p99 latency by 42%, and driven $3.2M in annual cloud infrastructure efficiencies.",
  skills: [
    {
      category: "Languages & Frameworks",
      items: ["TypeScript", "React", "Node.js", "Python", "Go", "Next.js", "GraphQL"],
    },
    {
      category: "Cloud & Distributed Systems",
      items: ["AWS (EKS, Lambda)", "Docker", "Kubernetes", "PostgreSQL", "Redis", "Kafka", "Terraform"],
    },
    {
      category: "AI & ML Architecture",
      items: ["OpenAI GPT-5.4", "LangChain", "Vector Embeddings", "vLLM", "Prompt Engineering"],
    },
  ],
  skillsList: ["TypeScript", "React", "Node.js", "Python", "AWS", "Kubernetes", "PostgreSQL", "Docker", "Redis", "Kafka"],
  experience: [
    {
      position: "Lead Cloud Architect",
      company: "Apex Distributed Labs",
      location: "San Francisco, CA",
      startDate: "2021",
      endDate: "Present",
      description: "Led core infrastructure team responsible for zero-downtime microservices and AI agent orchestration.",
      bullets: [
        "Architected multi-region Kubernetes cluster processing 140M+ daily events with 99.99% service availability",
        "Engineered real-time semantic caching layer in Redis, slashing database read latency by 58% and saving $180K/yr",
        "Spearheaded enterprise LLM agent deployment enabling automated code review for 120+ internal engineers",
      ],
    },
    {
      position: "Senior Systems Engineer",
      company: "Vanguard Cloud Technologies",
      location: "San Jose, CA",
      startDate: "2018",
      endDate: "2021",
      bullets: [
        "Migrated monolithic backend to containerized Go/Node.js microservices, cutting deployment cycle times from 4 hrs to 12 mins",
        "Implemented high-throughput event streaming with Kafka, accommodating a 300% traffic surge across Cyber Week",
        "Mentored 8 mid-level and junior engineers through technical architecture reviews and system design workshops",
      ],
    },
  ],
  education: [
    {
      degree: "Master of Science in Computer Science",
      field: "Computer Science",
      institution: "Stanford University",
      location: "Stanford, CA",
      graduationDate: "2018",
      gpa: "3.94 / 4.0",
      bullets: ["Specialization in Distributed Systems & Machine Intelligence", "Graduate Research Assistant at Stanford AI Lab"],
    },
    {
      degree: "Bachelor of Science in Software Engineering",
      field: "Software Engineering",
      institution: "UC Berkeley",
      location: "Berkeley, CA",
      graduationDate: "2016",
      gpa: "3.88 / 4.0",
      bullets: ["Dean's Honors List (All Semesters)", "President of Association for Computing Machinery (ACM)"],
    },
  ],
  projects: [
    {
      name: "HyperScale Vector Gateway",
      technologies: ["Rust", "Python", "gRPC", "pgvector", "Docker"],
      description: "High-performance vector search proxy delivering sub-8ms retrieval over 10M+ embedded document chunks.",
      url: "https://github.com/alexmorgan/vector-gateway",
      date: "2023",
    },
    {
      name: "PulseStream Monitoring Suite",
      technologies: ["React", "TypeScript", "ClickHouse", "WebSockets"],
      description: "Distributed telemetry dashboard visualizing latency metrics and error budgets across 40+ microservices.",
      url: "https://github.com/alexmorgan/pulsestream",
      date: "2022",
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
    "Published author: 'Low-Latency Sharding Strategies in Cloud-Native Databases' (IEEE Conf, 2021)",
    "Winner of Silicon Valley Global Cloud Hackathon (1st Place out of 280 teams)",
  ],
};
