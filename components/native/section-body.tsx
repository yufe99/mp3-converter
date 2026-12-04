// The body of one approved section: its prose, its steps, its list and its
// table, rendered in the site's own type. Every page maps over its own
// sections in the approved order; this only draws the shapes a section can
// hold, so no section's words are ever retyped.

import type { PageItem, PageSection, PageTable } from "./types";

function readItem(item: PageItem): { title?: string; body: string } {
  if (typeof item === "string") return { body: item };
  return { title: item.title ?? item.label, body: item.body ?? item.text ?? "" };
}

function readTable(table: PageTable): { head: string[]; rows: string[][] } {
  const head = table.columns ?? table.head ?? [];
  const rows = table.rows ?? table.body ?? [];
  return { head, rows };
}

export function SectionBody({ section }: { section: PageSection }) {
  const paragraphs = (section.body ?? "").split(/\n{2,}/).filter((line) => line.trim().length > 0);
  const steps = section.steps ?? [];
  const items = section.items ?? [];
  const table = section.table;

  return (
    <>
      {paragraphs.map((line, index) => (
        <p key={`p${index}`}>{line}</p>
      ))}
      {steps.length > 0 ? (
        <ol className="steps">
          {steps.map((step, index) => {
            const { title, body } = readItem(step);
            return (
              <li key={`s${index}`}>
                {title ? <h3>{title}</h3> : null}
                {body ? <p>{body}</p> : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {items.length > 0 ? (
        <ul className="blocks">
          {items.map((item, index) => {
            const { title, body } = readItem(item);
            return (
              <li key={`i${index}`}>
                {title ? <h3>{title}</h3> : null}
                {body ? <p>{body}</p> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {table ? (
        <div className="tablewrap">
          <table className="compare">
            {readTable(table).head.length > 0 ? (
              <thead>
                <tr>
                  {readTable(table).head.map((cell, index) => (
                    <th key={`h${index}`} scope="col">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody>
              {readTable(table).rows.map((row, index) => (
                <tr key={`r${index}`}>
                  {row.map((cell, cellIndex) => (
                    <td key={`c${cellIndex}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
