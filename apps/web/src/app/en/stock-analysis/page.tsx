import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import GuideLayout from "../../GuideLayout";

const title = "How to Analyze Indonesian Stocks";
const description =
  "A guide to researching IDX stocks using financial statements, company disclosures, news impact, and shareholder data.";

export const metadata = pageMetadata("en", title, description, "analysis");

export default function StockAnalysisGuide() {
  return (
    <GuideLayout locale="en" guide="analysis">
      <header className="space-y-4">
        <h1 className="text-3xl leading-tight font-bold md:text-4xl">
          {title}
        </h1>
        <p className="text-muted-foreground">
          Start with one ticker on the Indonesia Stock Exchange (IDX). Learn how
          the company makes money, read its financial statements, and check its
          disclosures for recent changes. Record the period and source of each
          figure so you can trace your conclusions back to the evidence.
        </p>
      </header>

      <section>
        <h2>1. Compare financial results across equivalent periods</h2>
        <p>
          Compare revenue, profit, and operating cash flow with the same period
          a year earlier. Check the notes if profit and cash flow move in
          different directions. At a seasonal company, comparing consecutive
          quarters can tell a different story from a year-over-year comparison.
        </p>
        <p>
          Search by ticker, financial year, and report type in the{" "}
          <a href="https://www.idx.co.id/id/perusahaan-tercatat/laporan-keuangan-dan-tahunan/">
            IDX financial and annual reports
          </a>
          .
        </p>
      </section>

      <section>
        <h2>2. Trace how news could affect the business</h2>
        <p>
          For a story about a new contract, check whether the value, timeline,
          and terms were disclosed. The effect on revenue depends on when the
          work is performed and how revenue is recognized. Confirm the details
          in the{" "}
          <a href="https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi">
            company disclosures on IDX
          </a>
          .
        </p>
        <p>
          Search by company or ticker in{" "}
          <Link href="/en?tab=news">News &amp; Impact</Link>. Select a ticker on
          a news card to see why it was linked to the story and how the impact
          was classified. Use that reasoning to identify which source documents
          to check.
        </p>
      </section>

      <section>
        <h2>3. Check shareholders and connections between companies</h2>
        <p>
          Ownership records show who is listed as holding shares and whether the
          same shareholder appears at multiple companies. When comparing
          periods, check both the number of shares and the ownership percentage.
          The percentage can change if the total number of shares changes, for
          example after a new share issue.
        </p>
        <p>
          See a worked example and data coverage in the{" "}
          <Link href="/en/share-ownership">
            guide to checking IDX share ownership
          </Link>
          .
        </p>
      </section>
    </GuideLayout>
  );
}
