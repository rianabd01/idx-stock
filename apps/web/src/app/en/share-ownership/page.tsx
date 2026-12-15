import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import GuideLayout from "../../GuideLayout";

const title = "How to Check IDX Share Ownership";
const description =
  "Find shareholders of IDX-listed companies, read ownership percentages and reporting dates, and follow a BBCA example.";

export const metadata = pageMetadata("en", title, description, "ownership");

export default function ShareOwnershipGuide() {
  return (
    <GuideLayout locale="en" guide="ownership">
      <header className="space-y-4">
        <h1 className="text-3xl leading-tight font-bold md:text-4xl">
          {title}
        </h1>
        <p className="text-muted-foreground">
          Look up a company by ticker, then check each shareholder’s share count
          and ownership percentage as of the stated date. IDX Stock Watch maps
          the relationships in published Indonesia Stock Exchange (IDX)
          ownership data.
        </p>
      </header>

      <section>
        <h2>Where is share ownership data published?</h2>
        <p>
          IDX publishes data from the Indonesia Central Securities Depository
          (KSEI), including the category for holdings above 1%. Choose the
          report type and check that its date matches the period you are
          researching.{" "}
          <a href="https://www.idx.co.id/id/perusahaan-tercatat/data-kepemilikan-saham/">
            View IDX share ownership data
          </a>
          .
        </p>
      </section>

      <section className="rounded border border-border bg-muted/40 p-4 sm:p-6">
        <h2>BBCA example as of November 30, 2026</h2>
        <p>
          The published data for that period lists PT Dwimuria Investama Andalan
          as holding <strong>54.94%</strong> of BBCA, equivalent to{" "}
          <strong>67,729,950,000 shares</strong>. The November 30, 2026 snapshot
          produced 6,872 ownership links for 943 listed companies. Check the
          date displayed on the graph to see which period is available now.
        </p>
        <p>
          <Link href="/en?tab=network&node=BBCA">
            Open the BBCA ownership graph
          </Link>{" "}
          and sign in to explore its shareholder relationships.
        </p>
      </section>

      <section>
        <h2>How to read arrows and relationship depth</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Search by shareholder name or company ticker in the{" "}
            <Link href="/en?tab=network">share ownership graph</Link>.
          </li>
          <li>
            Follow the arrow from the shareholder to the company whose shares it
            holds. The percentage shown applies to that specific link.
          </li>
          <li>
            Start at depth 1 to see direct relationships. Depths 2 and 3 let you
            follow links through other nodes. Each link in the path can have a
            different ownership percentage.
          </li>
        </ol>
      </section>

      <section>
        <h2>What the ownership data covers</h2>
        <p>
          The graph follows the threshold and reporting period of the source.
          Holdings below the disclosure threshold may be absent. Consult the
          company’s annual reports and official disclosures to verify changes in
          control or beneficial ownership.{" "}
          <Link href="/en/stock-analysis">
            Read the Indonesian stock analysis guide
          </Link>
          .
        </p>
      </section>
    </GuideLayout>
  );
}
