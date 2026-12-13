// Copies the public course catalog (no paid video IDs) into the pages as an offline fallback.
// Run after editing courses.js:  node build-demo.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { COURSES, publicCourse } from "./courses.js";
const json = JSON.stringify(COURSES.map(publicCourse)).replace(/</g, "\\u003c");
for (const f of ["public/course.html", "public/index.html"]) {
  const s = readFileSync(f, "utf8");
  const out = s.replace(/const DEMO=(__DEMO__|\[.*?\]);\/\*\/DEMO\*\//s, `const DEMO=${json};/*/DEMO*/`).replace("const DEMO=__DEMO__;", `const DEMO=${json};/*/DEMO*/`);
  writeFileSync(f, out);
}
console.log("demo catalog updated");
