// Builds ONE self-contained dist/index.html (CSS, JS and the legal text inlined). Upload just that file.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);
const read = p => readFileSync(new URL("web/" + p, root), "utf8");
const strip = s => s.replace(/^import .*;\s*$/gm, "");
const names = s => [...s.matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]);
const wrap = (src, pre = "") => `(() => {${pre}\n${strip(src).replace(/^export /gm, "")}\nreturn { ${names(src).join(", ")} };})()`;
const swap = (html, from, to) => { if (!html.includes(from)) throw new Error("build: missing " + from.slice(0, 40)); return html.replace(from, () => to); };

export function build() {
  const cfg = read("js/config.js");
  const url = cfg.match(/SUPABASE_URL = "([^"]+)"/)[1], key = cfg.match(/SUPABASE_KEY = "([^"]+)"/)[1];
  const [fmt, cty, api, main] = ["js/format.js", "js/countries.js", "js/api.js", "js/main.js"].map(read);
  const js = `const { ${names(fmt)} } = ${wrap(fmt)};\nconst { ${names(cty)} } = ${wrap(cty)};
const api = ${wrap(api, `const createClient = window.supabase.createClient; const SUPABASE_URL = ${JSON.stringify(url)}, SUPABASE_KEY = ${JSON.stringify(key)};`)};\n${strip(main)}`;

  let html = read("index.html");
  html = swap(html, '<link rel="stylesheet" href="css/styles.css">', `<style>\n${read("css/styles.css")}\n</style>`);
  html = swap(html, '<script type="module" src="js/main.js"></script>',
    `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>\n<script>\n(function () {\n${js}\n})();\n</script>`);

  // legal text becomes a pop-up inside the same file
  const legal = read("legal.html").match(/<h1>[\s\S]*?(?=<p><a href="\.\/">)/)[0]
    .replace('class="box"', 'style="background:#FFF3D6;border-left:6px solid #E8A93B;padding:12px 16px;border-radius:8px"');
  html = swap(html, '<a href="legal.html" style="color:inherit">', `<a href="#legal" onclick="document.getElementById('legalDlg').showModal();return false" style="color:inherit">`);
  html = swap(html, "</body>", `<dialog id="legalDlg" style="max-width:560px;width:calc(100% - 32px);border:0;border-radius:18px;padding:22px;background:#fff;color:#0E2430"><div style="font:15px/1.6 system-ui,sans-serif">${legal}<button class="btn" style="margin-top:12px" onclick="this.closest('dialog').close()">Close</button></div></dialog>\n</body>`);

  mkdirSync(new URL("dist/", root), { recursive: true });
  writeFileSync(new URL("dist/index.html", root), html);
  return html;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log("built dist/index.html,", build().length, "bytes");
