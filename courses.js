// ─────────────────────────────────────────────────────────────
//  YOUR COURSES — edit this file to add courses, prices and videos.
//  price: in rupees. Use 0 for a FREE course (students log in and enrol with one click,
//         no payment; it then shows in their My courses).
//  drive: the Google Drive file ID from the share link
//         drive.google.com/file/d/THIS_PART/view   (share setting: "Anyone with the link → Viewer")
//  youtube: optional instead of drive — ID from youtube.com/watch?v=THIS_PART
//  free: true = anyone can watch it (preview).
//  Video IDs here are NEVER sent to the browser unless the student bought the course
//  (or the lesson is free).
// ─────────────────────────────────────────────────────────────

export const COURSES = [
  {
    id: "coding-basics",
    title: "Coding Basics",
    tag: "Free course",
    file: "hello_world.py",
    price: 0,
    tagline: "Your first steps in programming, from zero.",
    points: ["How a program runs", "Variables, conditions and loops", "Functions explained simply", "Solving your first 10 problems"],
    lessons: [
      { id: "intro", title: "What is programming?", duration: "10 min", drive: "REPLACE_ME" },
      { id: "variables", title: "Variables and data types", duration: "20 min", drive: "REPLACE_ME" },
    ],
  },
  {
    id: "web-dev",
    title: "Web Development",
    tag: "MERN stack",
    file: "web_dev.jsx",
    price: 1499,
    tagline: "Build and deploy real full-stack apps.",
    points: ["HTML, CSS and JavaScript fundamentals", "React with hooks and state management", "REST APIs with Node.js and Express", "MongoDB, auth and deploying your app"],
    lessons: [
      { id: "intro", title: "Welcome + how this course works", duration: "5 min", drive: "REPLACE_ME", free: true },
      { id: "html-css", title: "HTML & CSS in one sitting", duration: "40 min", drive: "REPLACE_ME" },
      { id: "js-basics", title: "JavaScript basics", duration: "45 min", drive: "REPLACE_ME" },
    ],
  },
  {
    id: "dsa",
    title: "DSA Mastery",
    tag: "C++ / Java",
    file: "dsa.cpp",
    price: 999,
    tagline: "Pattern-based problem solving for coding rounds.",
    points: ["Arrays, strings, hashing and two pointers", "Recursion, backtracking and dynamic programming", "Trees, graphs and heaps", "Solving unseen problems under time pressure"],
    lessons: [
      { id: "intro", title: "How to study DSA (and not forget it)", duration: "8 min", drive: "REPLACE_ME", free: true },
      { id: "arrays", title: "Arrays & two pointers", duration: "35 min", drive: "REPLACE_ME" },
      { id: "hashing", title: "Hashing patterns", duration: "30 min", drive: "REPLACE_ME" },
    ],
  },
  {
    id: "system-design",
    title: "System Design",
    tag: "HLD + LLD",
    file: "system_design.md",
    price: 1299,
    tagline: "Design systems the way interviewers expect.",
    points: ["Scaling, caching and load balancing", "Databases, indexing and sharding", "Designing a URL shortener, chat app and feed", "Low-level design with OOP and patterns"],
    lessons: [
      { id: "intro", title: "What interviewers look for", duration: "10 min", drive: "REPLACE_ME", free: true },
      { id: "scaling", title: "Scaling 101", duration: "30 min", drive: "REPLACE_ME" },
    ],
  },
  {
    id: "interview-prep",
    title: "Interview Prep",
    tag: "Mock rounds",
    file: "interview_prep.sh",
    price: 499,
    tagline: "Turn knowledge into offers.",
    points: ["Resume and project storytelling", "CS fundamentals revision: OS, DBMS, CN", "HR and behavioral answers that sound like you", "Unlimited practice with the AI Interviewer"],
    lessons: [
      { id: "intro", title: "The 30-day plan", duration: "7 min", drive: "REPLACE_ME", free: true },
      { id: "resume", title: "Resume that gets shortlisted", duration: "25 min", drive: "REPLACE_ME" },
    ],
  },
];

export const findCourse = (id) => COURSES.find((c) => c.id === id);

// What anyone (logged out) may see: no video IDs except free previews.
export function publicCourse(c) {
  const { lessons, ...rest } = c;
  return {
    ...rest,
    lessons: lessons.map(({ youtube, drive, ...l }) => (l.free ? { ...l, youtube, drive } : l)),
  };
}
