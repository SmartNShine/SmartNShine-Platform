// Guides that answer questions people type into search. FeaturePage.jsx draws them like the product
// pages, and prerender-seo.mjs writes the same words into the HTML. Every guide needs a line in
// public/sitemap.xml and a rewrite in vercel.json (tests/search-pages.mjs checks both).
// `sample` is the worked example shown at the top. The people in the samples are made up.

export const GUIDE_PAGES = [
  {
    path: "/guides/resume-format-for-freshers",
    name: "Resume format for freshers",
    summary: "What to write, and in what order, when you have no work experience.",
    title: "Resume Format for Freshers with No Experience | SmartNShine",
    description:
      "A simple one-page resume format for freshers with no experience: the right section order, a full sample, career objective examples and skills to list.",
    palette: "amber",
    sample: {
      title: "Sample fresher resume",
      parts: [
        { label: "Contact", lines: ["Ananya Kulkarni", "Pune | ananya@example.com | linkedin.com/in/ananya-example"] },
        { label: "Objective", lines: ["Computer engineering graduate looking for a junior web developer role, with two finished React projects."] },
        { label: "Education", lines: ["B.E. Computer Engineering, 2026, CGPA 8.1", "Class 12, Science, 2022, 84%"] },
        { label: "Skills", lines: ["JavaScript, React, Node.js, MySQL, Git"] },
        { label: "Project", lines: ["Hostel complaint tracker: built with React and MySQL. Used by 120 students in one semester."] },
        { label: "Activities", lines: ["Organised a 2-day coding event for 80 students."] },
      ],
    },
    heading: ["Resume format for freshers", "with no experience."],
    intro:
      "Use one page and one column. Put your education, skills and projects near the top, because they are your proof when you have not had a job yet. Here is the order to follow, with a sample you can copy.",
    cta: { label: "Start with a template", to: "/templates", open: true },
    secondary: { label: "How to make a resume on your phone", to: "/guides/how-to-make-a-resume-on-your-phone" },
    stepsHeading: "Write your first resume in this order",
    steps: [
      { title: "Contact details", body: "Your name, city, phone number, a simple email address, and a LinkedIn or portfolio link if you have one." },
      { title: "A two-line objective", body: "Say which role you want and the strongest thing you bring to it. Change it for each kind of job." },
      { title: "Education and skills", body: "Newest degree first, with year and marks. Then list the skills you could answer questions about." },
      { title: "Projects and activities", body: "Two or three projects, internships or events. For each, write what you did, what you used and what came of it." },
    ],
    sections: [
      {
        heading: "Career objective examples for freshers",
        body: ["A good objective names the role and gives one piece of proof. Skip lines like \"seeking a challenging position in a reputed organisation\", which fit anyone."],
        examples: [
          { label: "Software", text: "Computer science graduate looking for a junior developer role. Built and launched a library booking app used by my college." },
          { label: "Accounts", text: "B.Com graduate looking for an accounts assistant role. Comfortable with Tally, GST basics and monthly reconciliation in Excel." },
          { label: "Marketing", text: "BBA graduate looking for a marketing trainee role. Ran the social media pages for a college festival with 2,000 visitors." },
          { label: "Teaching", text: "B.Ed graduate looking for a primary teacher role. Completed 16 weeks of school practice with classes 3 to 5." },
        ],
      },
      {
        heading: "How to describe a project",
        body: ["Do not stop at the project name. One clear line should say what you made, how you made it and what happened. Use a number only if it is true."],
        examples: [
          { label: "Weak", text: "Worked on a website project using React." },
          { label: "Better", text: "Built a complaint tracker for my hostel with React and MySQL, so requests could be followed online instead of in a paper register." },
        ],
      },
      {
        heading: "Skills to put on a fresher resume",
        body: ["Match the job post, and list only what you can explain. Good starting points:"],
        list: [
          "IT and engineering: programming languages, frameworks, databases, Git, design tools",
          "Commerce and banking: Excel, Tally, GST basics, bookkeeping, data entry",
          "Marketing and media: content writing, Canva, social media, basic analytics",
          "Any role: languages you speak, and teamwork or leadership shown through something you did",
        ],
      },
      {
        heading: "Mistakes that make a resume weaker",
        body: ["These are easy to fix before you apply:"],
        list: [
          "Two or three pages when one is enough",
          "Personal details nobody needs, such as religion, parents' names or full home address",
          "Skill bars and star ratings, which say little and can confuse hiring software",
          "One resume sent to every company without reading the job post",
          "A file called resume-final-2.pdf instead of your name and the role",
        ],
      },
    ],
    faqs: [
      { question: "What should a fresher write in the experience section?", answer: "If you have done an internship, training, freelance work or volunteering, put it there. If not, leave the section out and use Projects instead. An empty heading only draws attention to the gap." },
      { question: "How long should a fresher resume be?", answer: "One page. If it runs over, cut older school activities and shorten the project descriptions first." },
      { question: "Should I add a photo to my resume?", answer: "Usually not. Most private companies in India do not need one. Add a photo only if the job post or application form asks for it." },
      { question: "Do I need a declaration at the end of my resume?", answer: "Private companies rarely expect one. Some government and campus forms do. If yours does, one line is enough: \"I declare that the information given above is true to the best of my knowledge.\"" },
      { question: "Should I send my resume as a PDF or a Word file?", answer: "Send a PDF unless the employer asks for Word. A PDF looks the same on every phone and computer." },
      { question: "Should I mention a low CGPA?", answer: "If the company asks for it, be honest. If it does not, you can leave marks out and let your projects and skills lead." },
    ],
  },
  {
    path: "/guides/how-to-make-a-resume-on-your-phone",
    name: "Make a resume on your phone",
    summary: "Create a clean PDF resume without a laptop.",
    title: "How to Make a Resume on Your Phone (PDF) | SmartNShine",
    description:
      "Make a resume on your mobile without a laptop: what to keep ready, four simple steps, how to save the PDF on Android or iPhone, and what to check first.",
    palette: "blue",
    preview: "BuildPreview",
    heading: ["How to make a resume", "on your phone."],
    intro:
      "You do not need a laptop or an app. Open SmartNShine in your phone's browser, choose a template, fill in one section at a time and save a PDF that you can send on WhatsApp, by email or to a job portal.",
    cta: { label: "Make my resume", to: "/templates", open: true },
    secondary: { label: "See the fresher resume format", to: "/guides/resume-format-for-freshers" },
    stepsHeading: "Four steps on your mobile",
    steps: [
      { title: "Pick a template", body: "Open the templates page in Chrome or Safari and choose a simple one-column layout. Create a free account when asked, so your work is saved." },
      { title: "Fill in the sections", body: "Type your details, or upload an old PDF or Word resume and correct what it fills in." },
      { title: "Check the preview", body: "Tap the preview and zoom in. Look for spelling mistakes, missing dates and lines that spill onto a second page." },
      { title: "Save the PDF", body: "Tap download. Your phone's print screen opens, and you save the file from there." },
    ],
    sections: [
      {
        heading: "Keep these ready before you start",
        body: ["Typing on a phone is slower, so collect everything first. A note with these details saves the most time:"],
        list: [
          "Phone number and a simple email address",
          "College, degree, years and marks",
          "Names of two or three projects, with one line on each",
          "Internships, courses and certificates, with dates",
          "The job post you are applying for",
        ],
      },
      {
        heading: "How to save the PDF on Android and iPhone",
        body: ["If a new tab does not open, allow pop-ups for the site and tap download again."],
        examples: [
          { label: "Android", text: "On the print screen, choose \"Save as PDF\" as the printer, then tap the PDF button and pick a folder such as Downloads." },
          { label: "iPhone", text: "On the print screen, tap the share button, then choose \"Save to Files\". You can also send it to WhatsApp or Mail from there." },
        ],
      },
      {
        heading: "Check the file before you send it",
        body: ["Open the saved PDF on your phone, not only the preview:"],
        list: [
          "Press and hold on a word. If you can select it, hiring software can read it too",
          "Read your phone number and email once more, digit by digit",
          "Tap each link to see that it opens",
          "Rename the file to something like Ananya-Kulkarni-Accounts-Resume.pdf",
        ],
      },
      {
        heading: "Why not just use a photo or a screenshot?",
        body: [
          "A picture of a resume cannot be searched or copied, so a recruiter looking for \"Excel\" or \"Java\" may never find you. It also turns blurry when it is forwarded.",
          "A PDF made from real text stays sharp, prints on one page and works with application forms.",
        ],
      },
    ],
    faqs: [
      { question: "Can I make a resume on my phone for free?", answer: "Yes. The free SmartNShine plan includes one resume and one PDF download a month, and you do not need a card." },
      { question: "Do I need to install an app?", answer: "No. SmartNShine works in your phone's browser." },
      { question: "Can I start on my phone and finish on a laptop?", answer: "Yes. Your resume is saved to your account, so you can sign in on another device and continue." },
      { question: "Can I use an old resume that I have on WhatsApp?", answer: "Yes. Save the PDF or Word file to your phone, then upload it. Check every section afterwards, because some layouts are read incorrectly. The file must be smaller than 5 MB." },
      { question: "Which template is best on a phone?", answer: "A one-column template. It is easier to check on a small screen, and hiring software reads it in the right order." },
    ],
  },
  {
    path: "/guides/tell-me-about-yourself",
    name: "Tell me about yourself",
    summary: "Build a one-minute answer, with samples for freshers.",
    title: "Tell Me About Yourself: Fresher Sample Answers | SmartNShine",
    description:
      "How freshers can answer \"Tell me about yourself\" in an interview: a simple four-part structure, sample answers for different degrees and mistakes to avoid.",
    palette: "purple",
    sample: {
      title: "A one-minute answer in four parts",
      parts: [
        { label: "Who you are", lines: ["I'm Rohan, a final-year mechanical engineering student from Nagpur."] },
        { label: "Your proof", lines: ["For my final project, my team designed a low-cost seed planter. I handled the CAD drawings and testing."] },
        { label: "What you learned", lines: ["Our first design jammed in wet soil, so I learned to test early and change the design quickly."] },
        { label: "Why this job", lines: ["I'd like to start in product design, and this role works on farm equipment, which I already enjoy."] },
      ],
    },
    heading: ["\"Tell me about yourself\"", "answered well, for freshers."],
    intro:
      "The interviewer is not asking for your life story. They want a short reason to be interested in you for this job. Speak for about a minute, cover four things, and stop.",
    cta: { label: "Practise it out loud", to: "/interview" },
    secondary: { label: "How to prepare for the interview", to: "/guides/interview-preparation-for-freshers" },
    stepsHeading: "Build your answer in four parts",
    steps: [
      { title: "Say who you are", body: "Your name, what you study or studied, and where. One sentence is enough." },
      { title: "Give one proof", body: "Choose one project, internship or responsibility that fits this job, and say what you did yourself." },
      { title: "Share what you learned", body: "Mention one skill or lesson from it. This shows that you think about your work." },
      { title: "Connect it to the job", body: "Finish with why you applied for this role. It gives the interviewer an easy next question." },
    ],
    sections: [
      {
        heading: "Sample answers for freshers",
        body: ["Read them for the shape, then replace every detail with your own."],
        examples: [
          { label: "Computer science", text: "I'm Meera, a computer science graduate from Kochi. In my last year I built a bus-timing app for my college, and I wrote the part that updates times when a bus is late. It taught me to plan for things going wrong. I applied here because your team builds products people use every day, and I want to learn from that." },
          { label: "Commerce", text: "I'm Aditya, and I finished my B.Com in Indore this year. During a two-month internship at a local accounting firm I matched bank statements with ledgers and prepared GST data in Excel. I learned how much a small error can cost. I'm looking for an accounts role where I can keep building that accuracy." },
          { label: "Arts", text: "I'm Farah, and I studied English literature in Lucknow. I edited our college magazine for a year, which meant chasing deadlines and working with twelve student writers. I found that I like making other people's writing clearer, so this content role felt like a natural next step." },
        ],
      },
      {
        heading: "If you have no project or internship",
        body: [
          "Use something real that shows effort. Helping in a family shop, teaching younger students, organising an event or caring for someone while studying all show responsibility.",
          "Say what you did and what it taught you. Do not apologise for what you have not done yet.",
        ],
      },
      {
        heading: "Mistakes to avoid",
        body: ["Most weak answers have one of these problems:"],
        list: [
          "Reading your resume aloud from top to bottom",
          "Starting with your family background, unless they ask",
          "Using words like hardworking and passionate with nothing to support them",
          "Learning it word for word, so that one lost word stops you",
          "Talking for three minutes without a pause",
        ],
      },
      {
        heading: "How to practise without sounding rehearsed",
        body: [
          "Write only four short points, one for each part. Say the answer out loud five times using those points, and let the words change each time.",
          "Then record yourself or answer an AI interviewer. Listen for long pauses, speed and whether your last line points to the job.",
        ],
      },
    ],
    faqs: [
      { question: "How long should my answer be?", answer: "About 45 to 90 seconds. That is roughly 100 to 200 spoken words." },
      { question: "Is \"introduce yourself\" the same question?", answer: "Yes. \"Introduce yourself\", \"Tell me about yourself\" and \"Walk me through your resume\" can all start with the same four parts. For the last one, add a little more detail from your resume." },
      { question: "Should I talk about my family or hobbies?", answer: "Keep the first answer about work and study. Mention a hobby only if it is relevant or the interviewer asks." },
      { question: "What if my English is not fluent?", answer: "Use short, simple sentences and speak slowly. Clear is better than fancy. If the interviewer is comfortable with another language, you can politely ask whether you may use it." },
      { question: "Can I practise this answer on SmartNShine?", answer: "Yes. Every free account includes 30 minutes of AI interview practice with feedback on your answers. You need a laptop or desktop with a camera and microphone." },
    ],
  },
  {
    path: "/guides/interview-preparation-for-freshers",
    name: "Interview preparation for freshers",
    summary: "A simple plan for campus placements and first job interviews.",
    title: "How to Prepare for an Interview as a Fresher | SmartNShine",
    description:
      "A simple interview preparation plan for freshers and campus placements: what to study, common HR questions, how to answer them and what to do on the day.",
    palette: "emerald",
    preview: "PracticePreview",
    heading: ["How to prepare for an interview", "as a fresher."],
    intro:
      "You do not have to know everything. Know your own resume, learn what the job needs, and practise speaking your answers aloud. This plan works for campus placements and off-campus interviews.",
    cta: { label: "Try a mock interview", to: "/interview" },
    secondary: { label: "Answer \"Tell me about yourself\"", to: "/guides/tell-me-about-yourself" },
    stepsHeading: "A plan for the week before",
    steps: [
      { title: "Days 1 and 2: your resume", body: "Take every line and ask, \"What could they ask me about this?\" Prepare a short answer for each project, skill and gap." },
      { title: "Days 3 and 4: the job", body: "Read the job post twice. Revise the basics of each required skill, and find out what the company sells and who buys it." },
      { title: "Days 5 and 6: speak", body: "Answer common questions out loud with a friend, a mirror or an AI interviewer. Fix two things each time, not ten." },
      { title: "Day 7: get ready", body: "Print or save your documents, test your camera or plan your route, and sleep properly." },
    ],
    sections: [
      {
        heading: "Common HR questions, and what they really ask",
        body: ["You will hear most of these in some form. Prepare points, not speeches."],
        examples: [
          { label: "Why should we hire you?", text: "They want your best match with the job. Name two things the role needs and give one proof of each." },
          { label: "What is your weakness?", text: "They want honesty. Choose something real that will not stop you doing the job, and say what you are doing about it." },
          { label: "Where do you see yourself in five years?", text: "They want to know if you will stay and grow. Talk about the skills you hope to build, not a job title." },
          { label: "Why do you want to work here?", text: "They want to see that you looked them up. Mention one product, project or value, and why it matters to you." },
        ],
      },
      {
        heading: "What happens in a campus placement",
        body: ["Every company is different, so ask your placement cell for the exact rounds. Many follow this order:"],
        list: [
          "Online test: aptitude, reasoning, English and sometimes coding",
          "Group discussion: listen, add one clear point, and bring quieter people in",
          "Technical interview: your projects and the basics of your main subjects",
          "HR interview: your goals, location, joining date and salary questions",
        ],
      },
      {
        heading: "How to answer when you do not know",
        body: [
          "Do not guess with confidence. Say what you do know, then how you would find the rest: \"I haven't used that, but I've worked with something similar, so I'd start by...\"",
          "Interviewers often ask hard questions on purpose, to see how you think. A calm, honest answer can help you more than a lucky one.",
        ],
      },
      {
        heading: "On the day of the interview",
        body: ["Small things keep you calm:"],
        list: [
          "Arrive or log in 10 to 15 minutes early",
          "Keep your resume, ID and mark sheets together",
          "For a video call, sit facing a window or lamp and close other apps",
          "Wait for the question to finish, then take a breath before you answer",
          "Ask one question at the end, such as what the first three months look like",
        ],
      },
    ],
    faqs: [
      { question: "How many days do I need to prepare for an interview?", answer: "A week is comfortable if you know your subjects. With only one day, prepare your introduction, your projects and the main skills in the job post." },
      { question: "What questions are asked in a fresher interview?", answer: "Expect \"Tell me about yourself\", questions on your projects and main subjects, your strengths and weaknesses, why you want the job, and whether you can relocate." },
      { question: "What should I wear to a campus interview?", answer: "Clean, simple formal clothes that you can sit in comfortably. Follow your college's dress code if there is one." },
      { question: "How do I stop being nervous?", answer: "Practise aloud until your first answer feels easy, because the first minute is usually the hardest. Slow breathing before you start helps too." },
      { question: "Can AI help me prepare for an interview?", answer: "Yes. An AI mock interview lets you practise speaking and shows which answers were unclear. SmartNShine includes 30 free minutes. Use it to improve your own answers, not to memorise someone else's." },
    ],
  },
];
