import { RichText } from "./rich-text";

export type CopyItem = { title: string; body: string };
export type CopyTableRow = { cells: string[] };
export type CopyTable = {
  caption?: string;
  columns: string[];
  rows: CopyTableRow[];
  lastCheckedAt?: string;
};
export type CopySection = {
  id: string;
  title: string;
  body?: string;
  items?: CopyItem[];
  steps?: CopyItem[];
  table?: CopyTable;
  paragraphs?: string[];
};
export type CopyCta = { label: string; href: string; primary?: boolean };
export type PageCopy = {
  title: string;
  description: string;
  h1: string;
  heroText?: string;
  ctas?: CopyCta[];
  sections: CopySection[];
  faq?: { question: string; answer: string }[];
  updated?: string;
};

export function SectionBody({ section }: { section: CopySection }) {
  return (
    <>
      {section.body ? (
        <p>
          <RichText text={section.body} />
        </p>
      ) : null}
      {section.paragraphs
        ? section.paragraphs.map((paragraph, index) => (
            <p key={index}>
              <RichText text={paragraph} />
            </p>
          ))
        : null}
      {section.items ? (
        <ul className="pointlist">
          {section.items.map((item) => (
            <li key={item.title}>
              <p className="pointlist__title">{item.title}</p>
              <p>
                <RichText text={item.body} />
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {section.steps ? (
        <ol className="steps">
          {section.steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>
                <RichText text={step.body} />
              </p>
            </li>
          ))}
        </ol>
      ) : null}
      {section.table ? (
        <div className="table-scroll">
          <table className="compare">
            {section.table.caption ? <caption>{section.table.caption}</caption> : null}
            <thead>
              <tr>
                {section.table.columns.map((column, index) => (
                  <th key={column} scope={index === 0 ? "col" : "col"}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.table.rows.map((row) => (
                <tr key={row.cells.join("|")}>
                  {row.cells.map((cell, index) =>
                    index === 0 ? (
                      <th key={index} scope="row">
                        {cell}
                      </th>
                    ) : (
                      <td key={index}>{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {section.table.lastCheckedAt ? (
            <p className="legal-meta">
              Last checked:{" "}
              <time dateTime={section.table.lastCheckedAt}>{section.table.lastCheckedAt}</time>
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
