// Run offline with: node --test tests/mcp-approval.test.cjs
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

const source = readFileSync(
  path.join(__dirname, "../components/mcp-approval.tsx"), "utf8"
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
});

// Use React's actual server renderer; the Button stand-in lets us test just
// the approval card without mounting the rest of the Next.js application.
const exportsObject = {};
new Function("require", "exports", outputText)(
  (name) => name === "./ui/button"
    ? { Button: ({ children }) => React.createElement("button", null, children) }
    : require(name),
  exportsObject
);
function render(args) {
  const item = {
    type: "mcp_approval_request",
    id: "approval",
    name: "send_email",
    server_label: "demo",
    ...(args === undefined ? {} : { arguments: args }),
  };
  return renderToStaticMarkup(
    React.createElement(exportsObject.default, { item, onRespond: () => {} })
  );
}

test("the argument preview shows the supplied action target", () => {
  const markup = render('{"to":"example@example.com"}');
  assert.match(markup, /Arguments/);
  assert.match(markup, /example@example\.com/);
  assert.match(markup, /<button>Approve<\/button>/);
  assert.match(markup, /<button>Decline<\/button>/);
});
test("missing and empty arguments leave the original card", () => {
  assert.doesNotMatch(render(undefined), /<pre/);
  assert.doesNotMatch(render(""), /<pre/);
});
test("HTML-like input remains inert, escaped text", () => {
  const markup = render("<img src=x onerror=alert(1)>");
  assert.match(markup, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(markup, /<img/);
});
test("long arguments remain visible in a bounded, scrollable preview", () => {
  const markup = render("x".repeat(2000));
  assert.match(markup, /max-h-48 overflow-auto/);
  assert.match(markup, /x{2000}/);
});
