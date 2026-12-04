import type { ReactNode } from "react";

/** The copy in content/*.json carries its links as [words](href). */
export function RichText({ text }: { text?: string }): ReactNode {
  if (!text) return null;
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((part, index) => {
        const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (!match) return <span key={index}>{part}</span>;
        const external = /^https?:\/\//.test(match[2]);
        return (
          <a key={index} href={match[2]} {...(external ? { rel: "noopener nofollow" } : {})}>
            {match[1]}
          </a>
        );
      })}
    </>
  );
}
