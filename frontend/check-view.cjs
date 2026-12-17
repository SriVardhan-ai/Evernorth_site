// Render the real component with a synthetic session and the saved report.
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { build } = require("esbuild");
const report = require("../reports/latest.json");
const dom = new JSDOM("<main></main>");
global.window = dom.window;
global.document = window.document;
global.fetch = async (path, options) => {
  assert.equal(path, "/api/verify/summary");
  assert.equal(options.headers.Authorization, "Bearer fixture");
  return { ok: true, json: async () => report };
};

async function test() {
  const result = await build({
    entryPoints: ["src/portal/Verification.jsx"], bundle: true, write: false,
    jsx: "automatic", format: "cjs", platform: "node", external: ["react"],
    plugins: [{
      name: "session",
      setup(builder) {
        builder.onLoad({ filter: /context\.jsx$/ }, () => ({
          contents: "const auth={getAccessToken:async()=> 'fixture'}; export function useSite(){return {auth}}",
        }));
      },
    }],
  });
  const script = new (require("node:module").Module)("view", module);
  script.paths = module.paths;
  script._compile(result.outputFiles[0].text, "view.cjs");
  const React = require("react");
  const root = require("react-dom/client").createRoot(document.querySelector("main"));
  global.IS_REACT_ACT_ENVIRONMENT = true;
  await React.act(async () => root.render(React.createElement(script.exports.default)));
  assert.equal(document.querySelectorAll("tbody tr").length, report.results.length);
  assert.equal(document.querySelectorAll("table").length, new Set(report.results.map(r => r.section)).size);
  for (const [i,row] of [...document.querySelectorAll("tbody tr")].entries()) {
    const r = report.results[i];
    assert.ok(row.textContent.includes(r.id + " · " + r.name));
    assert.equal(row.querySelector("strong").textContent, r.passed == null ? "Not run" : r.passed ? "Pass" : "Fail");
  }
  await React.act(async () => root.unmount());
  console.log("Verified",report.results.length,"rows");
}
test().catch(e => { console.error(e); process.exitCode=1; });
