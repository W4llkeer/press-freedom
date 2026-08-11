import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const source = path.join(dist, "index.html");
const targetDir = path.join(dist, "app");
const target = path.join(targetDir, "index.html");

if (!fs.existsSync(source)) {
  throw new Error("dist/index.html was not found after build");
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, target);
