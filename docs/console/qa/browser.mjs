// Capture the workspace using a disposable Chrome profile and the existing evaluation login.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { spawn } from "node:child_process";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const profile = await fs.mkdtemp(path.join(os.tmpdir(), "axios-console-"));
const chrome = spawn(
  process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  [
    "--headless=new",
    "--disable-gpu",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, limit = 30000) {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    try {
      const r = await fn();
      if (r) return r;
    } catch {}
    await delay(150);
  }
  throw Error("Timeout: " + String(fn).slice(0, 160));
}
try {
  const port = (
    await until(() =>
      fs.readFile(path.join(profile, "DevToolsActivePort"), "utf8"),
    )
  ).split("\n")[0];
  const tabs = await (
    await fetch("http://127.0.0.1:" + port + "/json/list")
  ).json();
  const ws = new WebSocket(
    tabs.find((t) => t.type === "page").webSocketDebuggerUrl,
  );
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const runtimeErrors = [];
  const failedUrls = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === "Runtime.exceptionThrown")
      runtimeErrors.push(
        m.params.exceptionDetails.exception?.description ||
          m.params.exceptionDetails.text,
      );
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error")
      failedUrls.add(m.params.entry.url || m.params.entry.text);
    if (pending.has(m.id)) {
      const [ok, fail] = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) fail(Error(m.error.message));
      else ok(m.result);
    }
  };
  function call(method, params = {}) {
    return new Promise((ok, fail) => {
      pending.set(++id, [ok, fail]);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function run(expression) {
    const r = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails)
      throw Error(
        r.exceptionDetails.exception?.description || r.exceptionDetails.text,
      );
    return r.result.value;
  }
  const origin = process.env.QA_ORIGIN || "http://localhost:3000";
  async function go(route) {
    await call("Page.navigate", { url: origin + route });
    await until(() =>
      run(
        "location.pathname === " +
          JSON.stringify(route.split("?")[0]) +
          ' && document.readyState==="complete"',
      ),
    );
  }
  async function size(w, h) {
    await call("Emulation.setDeviceMetricsOverride", {
      width: w,
      height: h,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }
  async function shot(name) {
    await delay(300);
    const { data } = await call("Page.captureScreenshot", { format: "png" });
    await fs.mkdir(path.join(root, "screenshots"), { recursive: true });
    await fs.writeFile(
      path.join(root, "screenshots", name + ".png"),
      Buffer.from(data, "base64"),
    );
  }
  await call("Runtime.enable");
  await call("Log.enable");
  await size(1440, 900);
  await go("/login");
  async function login(expectedPath) {
    await until(async () => {
      const form = await run(
        '[...document.querySelectorAll("button")].some(x=>x.innerText==="Launch Evaluation Preview")',
      );
      if (form) return true;
      await run(
        '[...document.querySelectorAll("button")].find(x=>x.innerText==="Evaluation Preview")?.click()',
      );
      return false;
    });
    await run(
      '[...document.querySelectorAll("button")].find(x=>x.innerText==="Launch Evaluation Preview").click()',
    );
    await until(() =>
      run(
        "location.pathname===" +
          JSON.stringify(expectedPath) +
          ' && !!document.querySelector("main h1")',
      ),
    );
  }
  await login("/workspace");
  if (process.argv[2] === "before") {
    await shot("before-home-1440");
    await go("/workspace/documents");
    await until(() => run('!!document.querySelector("main h1")'));
    await shot("before-documents-1440");
  } else {
    const textBody = () => run('document.querySelector("main")?.innerText||""');
    const click = async (expr) => {
      await until(() => run("!!(" + expr + ")"));
      await run("(" + expr + ").click()");
    };
    const label = (s) =>
      "document.querySelector(" +
      JSON.stringify('[aria-label="' + s + '"]') +
      ")";
    const key = async (key, code, modifiers = 0) => {
      await call("Input.dispatchKeyEvent", {
        type: "keyDown",
        key,
        code,
        modifiers,
        windowsVirtualKeyCode:
          key === "Escape"
            ? 27
            : key === "Enter"
              ? 13
              : key === "ArrowDown"
                ? 40
                : 75,
      });
      await call("Input.dispatchKeyEvent", {
        type: "keyUp",
        key,
        code,
        modifiers,
      });
    };
    const routes = [
      "",
      "apps",
      "overview",
      "documents",
      "search?q=pump",
      "assistant",
      "knowledge",
      "maintenance",
      "settings",
    ];
    for (const [width, height] of [
      [1440, 900],
      [1920, 1080],
      [1280, 800],
      [390, 844],
    ]) {
      await size(width, height);
      for (const route of routes) {
        await go("/workspace" + (route ? "/" + route : ""));
        await until(() => run('!!document.querySelector("main h1")'));
        if (route.includes("search?"))
          await until(() =>
            run('!!document.querySelector(".ax-result-record")'),
          );
        const dimensions = await run(
          '({client:document.querySelector("main").clientWidth,scroll:document.querySelector("main").scrollWidth})',
        );
        if (dimensions.scroll > dimensions.client + 1)
          throw Error(
            "Main overflow " +
              width +
              " " +
              route +
              ": " +
              JSON.stringify(dimensions),
          );
        await shot("after-" + (route.split("?")[0] || "home") + "-" + width);
        if (route === "") {
          await click(label("Application launcher"));
          await until(() => run('!!document.querySelector("dialog[open]")'));
          await shot("after-launcher-" + width);
          await key("Escape", "Escape");
          await key("k", "KeyK", 2);
          await until(() =>
            run('document.activeElement?.getAttribute("role")==="combobox"'),
          );
          await call("Input.insertText", { text: "document" });
          await until(() =>
            run(
              'document.querySelector("[role=option]")?.textContent.includes("Document")',
            ),
          );
          await shot("after-discovery-" + width);
          await key("ArrowDown", "ArrowDown");
          await key("Enter", "Enter");
          await until(() => run('!document.querySelector("dialog[open]")'));
          if (width === 390) {
            await click(label("Open navigation"));
            await until(() =>
              run('!!document.querySelector("dialog[open] .ax-links")'),
            );
            await key("Escape", "Escape");
          }
        }
      }
      console.log("Viewport passed", width, height);
    }
    await go("/workspace/apps");
    await click(label("Pin Document Intelligence"));
    await go("/workspace/favorites");
    await until(async () =>
      (await textBody()).includes("Document Intelligence"),
    );
    await go("/workspace/documents");
    await click(
      '[...document.querySelectorAll("td button")].find(x=>x.innerText.includes("PUMP"))',
    );
    await until(() => run('location.search.includes("doc=")'));
    await click(label("Pin PND-4012_PUMP_STATION_PID.pdf"));
    await go("/workspace/recent");
    await until(async () => (await textBody()).includes("PND-4012"));
    await go("/workspace/admin");
    await until(async () => (await textBody()).includes("Access restricted"));
    for (const route of [
      "integrations",
      "issues",
      "intelligence",
      "compliance",
      "telemetry",
      "investigations",
      "voice",
      "catalog",
    ]) {
      await go("/workspace/" + route);
      await until(() => run('!!document.querySelector("main h1")'));
      console.log("Route passed", route);
    }
    await go("/workspace/issues");
    await click(
      '[...document.querySelectorAll("button")].find(x=>x.innerText==="New request")',
    );
    await run(
      'document.querySelector("input[name=title]").value="Browser QA request";document.querySelector("main form").requestSubmit()',
    );
    await until(async () => (await textBody()).includes("Browser QA request"));
    await go("/workspace/settings");
    await click('document.querySelector("input[type=checkbox]")');
    await until(() =>
      run('document.querySelector(".ax-console").dataset.density==="compact"'),
    );
    await click(label("Account menu"));
    await click(
      '[...document.querySelectorAll("dialog button")].find(x=>x.innerText==="Sign out")',
    );
    await until(() => run('location.pathname==="/login"'));
    await size(1440, 900);
    await call("Page.navigate", {
      url: origin + "/workspace/documents?doc=doc_pid_4012",
    });
    await until(() => run('location.pathname==="/login"'));
    await login("/workspace/documents");
    await until(() => run('location.search.includes("doc_pid_4012")'));
    await go("/workspace/favorites");
    await until(async () => (await textBody()).includes("No favorites yet"));
    await go(
      "/workspace/apps?group=" + encodeURIComponent("Industrial operations"),
    );
    await until(async () => (await textBody()).includes("Maintenance"));
    if (
      await run(
        '[...document.querySelectorAll(".ax-row strong")].some(x=>x.textContent==="Axios Assistant")',
      )
    )
      throw Error("Category filter leaked another category");
    await go("/workspace/documents?action=upload");
    await until(() => run('!!document.querySelector("input[type=file]")'));
    await run(
      '(()=>{const dt=new DataTransfer();dt.items.add(new File(["Inspection notes"],"qa-notes.txt",{type:"text/plain"}));const input=document.querySelector("input[type=file]");input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));})()',
    );
    await until(async () => (await textBody()).includes("qa-notes.txt"));
    await click(
      '[...document.querySelectorAll("td button")].find(x=>x.innerText==="qa-notes.txt")',
    );
    await until(() => run('!!document.querySelector("a[download]")'));
    await go("/workspace/integrations");
    await click(
      '[...document.querySelectorAll("button")].find(x=>x.innerText==="Select for preview")',
    );
    await until(async () =>
      (await textBody()).includes("Selected for preview"),
    );
    console.log("Browser error URLs", Array.from(failedUrls));
    if (runtimeErrors.length) throw Error(runtimeErrors.join("\n"));
    console.log(
      "Interaction checks passed, including fresh-session isolation and signed-out deep-link return.",
    );
  }
  ws.close();
} finally {
  chrome.kill();
  await delay(500);
  await fs
    .rm(profile, { recursive: true, force: true, maxRetries: 3 })
    .catch(() => {});
}
