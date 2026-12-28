#!/usr/bin/env node
/* 把 help.md 预渲染进 help.html（减少 help 页首屏 JS/网络请求与布局抖动）
   改完 help.md 后运行：node scripts/render-help.cjs */
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const marked = require(path.join(root, "assets/marked.min.js"));

let md = fs.readFileSync(path.join(root, "help.md"), "utf8");
const start = md.indexOf("## 第一部分");
if (start > 0) md = md.slice(start);
const html = marked.parse(md, { gfm: true, breaks: false });

const pagePath = path.join(root, "help.html");
const START = "<!-- HELP_CONTENT_START -->";
const END = "<!-- HELP_CONTENT_END -->";
const page = fs.readFileSync(pagePath, "utf8");
const re = new RegExp(START + "[\\s\\S]*?" + END);
if (!re.test(page)) throw new Error("help.html missing HELP_CONTENT markers");
fs.writeFileSync(pagePath, page.replace(re, START + "\n" + html.trim() + "\n" + END));
console.log("help.html updated:", html.trim().length, "chars");
