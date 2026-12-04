import Image from "next/image";

const marks: Record<string, string[]> = {
  "google-workspace": ["google-workspace.png"],
  slack: ["slack.png"],
  jira: ["jira.svg"],
  confluence: ["confluence.svg"],
  github: ["github.svg"],
  notion: ["notion.svg"],
  "meeting-notes": ["granola.png", "fireflies.png"],
  "glean-mcp": ["glean.png"],
  context7: ["context7.png"],
  deepwiki: ["deepwiki.png"],
  mem0: ["mem0.svg"],
  "company-db": ["postgresql.png", "mysql.svg"],
  snowflake: ["snowflake.svg"],
};

export function McpLogoDispatcher({
  id,
  size = 22,
  className,
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  return (
    marks[id]?.map((file) => (
      <Image
        key={file}
        unoptimized
        className={className}
        src={"/integrations/" + file}
        width={size}
        height={size}
        alt=""
      />
    )) ?? null
  );
}
