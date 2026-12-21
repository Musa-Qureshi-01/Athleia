import { readFileSync } from "node:fs";
import { join } from "node:path";

export type Schema = {
  $ref?: string; type?: string; format?: string; description?: string;
  enum?: string[]; default?: unknown; const?: unknown; pattern?: string;
  minLength?: number; maxLength?: number; minimum?: number; maximum?: number; maxItems?: number;
  properties?: Record<string, Schema>; required?: string[]; items?: Schema;
  anyOf?: Schema[]; allOf?: Schema[]; additionalProperties?: boolean | Schema;
};
export type Parameter = {
  name: string; description: string; required: boolean; in: string; schema: Schema; example?: string | number;
};
type Media = { schema: Schema; example: unknown };
type Response = { $ref?: string; description: string; content?: Record<string, Media> };
type Operation = {
  operationId: string; tags: string[]; summary: string; description: string;
  parameters: Parameter[]; requestBody?: { content: Record<string, Media> };
  "x-permissions": string[]; "x-application": string; responses: Record<string, Response>;
};
type Spec = {
  tags: { name: string }[]; paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema>; responses: Record<string, Response> };
};
const spec: Spec = JSON.parse(readFileSync(join(process.cwd(), "public/api-reference/openapi.json"), "utf8"));

export function resolve(schema: Schema): Schema {
  if (schema.$ref) return { ...spec.components.schemas[schema.$ref.split("/").at(-1)!], ...schema };
  if (!schema.allOf) return schema;
  const parts = schema.allOf.map(resolve);
  return { type: "object", required: parts.flatMap((part) => part.required ?? []),
    properties: Object.assign({}, ...parts.map((part) => part.properties)) };
}

export const endpoints = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([verb, op]) => {
    const method = verb.toUpperCase();
    const href = "/api-reference/" + op.operationId.replace(/[A-Z]/g, (s) => "-" + s.toLowerCase());
    const responses = Object.entries(op.responses).map(([status, entry]) => {
      const res = entry.$ref ? spec.components.responses[entry.$ref.split("/").at(-1)!] : entry;
      return { status, description: res.description, media: res.content?.["application/json"] };
    });
    const [mime, request] = Object.entries(op.requestBody?.content ?? {})[0] ?? [];
    return { ...op, method, href, title: op.summary, path, responses, mime, request,
      body: [method, path, op.summary, op.description, ...op.parameters.map((p) => p.name)].join(" ") };
  }));
export type Endpoint = typeof endpoints[number];

function guides(name: string, ...slugs: string[]) {
  return { name, pages: slugs.map((slug) => {
    const body = readFileSync(join(process.cwd(), "content/api-reference", slug + ".md"), "utf8").replaceAll("\r\n", "\n");
    const [heading, description] = body.split("\n\n");
    return { title: heading.slice(2), body, description, href: "/api-reference" + (slug === "index" ? "" : "/" + slug) };
  }) };
}

type Guide = ReturnType<typeof guides>["pages"][number];
export const groups: { name: string; pages: (Guide | Endpoint)[] }[] = [
  guides("Overview", "index", "authentication", "requests", "errors"),
  ...spec.tags.map(({ name }) => ({ name, pages: endpoints.filter((op) => op.tags[0] === name) })),
  guides("Protocols & workflows", "indexing", "voice", "mcp"),
];
type Page = (Guide | Endpoint) & { group: string };
export const pages = groups.flatMap<Page>(({ name, pages }) => pages.map((page): Page => ({ ...page, group: name })));
