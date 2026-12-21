"use client";

import { useState } from "react";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import { Copy } from "../docs/navigation";
import type { Parameter } from "./library";

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("json", json);
hljs.registerLanguage("python", python);
hljs.registerLanguage("javascript", javascript);

type Props = {
  method: string; path: string; parameters: Parameter[]; mime?: string; initial?: string;
  responses: { status: string; value?: string }[];
};

function snippet(language: string, method: string, url: string, headers: Record<string, string>, payload?: string) {
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  const pairs = Object.entries(headers);
  const args = pairs.map(([key, value]) => "  -H " + quote(key + ": " + value));
  const lines = pairs.map(([key, value]) => "    " + JSON.stringify(key) + ": " + JSON.stringify(value) + ",");
  const data = JSON.stringify(payload);
  const empty = method === "DELETE";
  if (language === "python") return [
    "import os", "from urllib.request import Request, urlopen", "",
    'url = os.environ["AXIOS_ORIGIN"] + ' + JSON.stringify(url),
    'session = os.environ["AXIOS_SESSION"]', "headers = {", '    "Authorization": "Bearer " + session,', ...lines, "}",
    "req = Request(url, method=" + JSON.stringify(method) + ", headers=headers" + (payload === undefined ? "" : ',\n    data=' + data + '.encode("utf-8")') + ")",
    "with urlopen(req, timeout=50) as response:", empty ? "    print(response.status)" : '    print(response.read().decode("utf-8"))',
  ].join("\n");
  if (language === "javascript") return [
    "const { AXIOS_ORIGIN, AXIOS_SESSION } = process.env;", "const response = await fetch(",
    "  AXIOS_ORIGIN + " + JSON.stringify(url) + ", {", "  method: " + JSON.stringify(method) + ",",
    "  headers: {", '    "Authorization": "Bearer " + AXIOS_SESSION,', ...lines, "  },",
    ...(payload === undefined ? [] : ["  body: " + data + ","]), "  redirect: 'error',", "});",
    "if (!response.ok) throw Error(await response.text());", empty ? "console.log(response.status);" : "console.log(await response.json());",
  ].join("\n");
  return [
    'curl -sS -X ' + method + ' "$AXIOS_ORIGIN' + url + '"',
    '  -H "Authorization: Bearer $AXIOS_SESSION"', ...args,
    ...(payload === undefined ? [] : ["  --data-binary " + quote(payload)]),
  ].join(" \\\n");
}

function Code({ value, language, children }: { value?: string; language: string; children: React.ReactNode }) {
  return <div className="doc-code">
    <div>{children}{value !== undefined && <Copy value={value} />}</div>
    {value === undefined ? <p>No response body</p> : <pre tabIndex={0}><code
      dangerouslySetInnerHTML={{ __html: hljs.highlight(value, { language }).value }} /></pre>}
  </div>;
}

export function Builder({ method, path, parameters, mime, initial, responses }: Props) {
  const [language, setLanguage] = useState("bash");
  const [status, setStatus] = useState(responses[0].status);
  const defaults = Object.fromEntries(parameters.map((p) => [p.name, String(p.example ?? "")]));
  const [values, setValues] = useState<Record<string, string>>(defaults);
  const [body, setBody] = useState(initial);
  let url = path;
  const headers: Record<string, string> = {};
  const query = new URLSearchParams();
  const errors: string[] = [];
  for (const { name, schema, required, in: location } of parameters) {
    const value = values[name];
    if (!required && !value) continue;
    const constraint = schema.anyOf?.[0] ?? schema;
    if (!value || (constraint.format === "uuid" && !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)) ||
        (constraint.type === "integer" && (!/^\d+$/.test(value) || +value < (constraint.minimum ?? 1) || +value > (constraint.maximum ?? 200))) ||
        (constraint.enum && !constraint.enum.includes(value))) {
      errors.push("Check " + name + ".");
      continue;
    }
    if (location === "path") url = url.replace("{" + name + "}", encodeURIComponent(value));
    if (location === "query") query.set(name, value);
    if (location === "header") headers[name] = value;
  }
  if (query.size) url += "?" + query;
  if (mime) headers["Content-Type"] = mime;
  if (mime === "application/json" && body !== undefined) {
    try {
      const parsed = JSON.parse(body);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) errors.push("Enter a JSON object.");
    } catch { errors.push("Fix JSON syntax to regenerate the request."); }
  } else if (body !== undefined && (!body || body.startsWith("@") || body.includes("\0"))) {
    errors.push("Use plain example text without a leading @ or null bytes.");
  }
  const value = snippet(language, method, url, headers, body);
  return <aside className="api-builder" id="examples" aria-label="Offline examples">
    <div className="api-url"><span className="api-method" data-method={method}>{method}</span>{url}</div>
    <details className="api-edit">
      <summary>Edit example <span>Offline</span></summary>
      <p>Use fictional values only. Checks parameter formats and JSON syntax. Nothing is submitted.</p>
      {parameters.map(({ name, schema, required }) => <label key={name}>{name}{!required && " (optional)"}
        {schema.enum ? <select value={values[name]} onChange={(e) => setValues({ ...values, [name]: e.target.value })}>
          {schema.enum.map((v) => <option key={v}>{v}</option>)}
        </select> : <input autoComplete="off" spellCheck={false} value={values[name]} maxLength={64}
          onChange={(e) => setValues({ ...values, [name]: e.target.value })} />}
      </label>)}
      {body !== undefined && <label>{mime === "application/json" ? "JSON body" : "UTF-8 bytes · update the reservation digest and size if edited"}
        <textarea spellCheck={false} rows={6} maxLength={16000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>}
      <button onClick={() => { setValues(defaults); setBody(initial); }}>Reset example</button>
    </details>
    {errors.length ? <p role="alert">{errors.join(" ")}</p> :
      <Code value={value} language={language}>
        <select aria-label="Request language" value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="bash">cURL</option><option value="python">Python</option><option value="javascript">JavaScript · Node</option>
        </select>
      </Code>}
    <Code language="json" value={responses.find((item) => item.status === status)?.value}>
      <label>Illustrative response <select aria-label="Response status" value={status} onChange={(e) => setStatus(e.target.value)}>
        {responses.map((item) => <option key={item.status}>{item.status}</option>)}
      </select></label>
    </Code>
    <p>Static examples. Edits change only the request.</p>
  </aside>;
}
