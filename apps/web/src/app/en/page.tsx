import StockPage, { readTab, stockMetadata } from "../StockPage";

export async function generateMetadata({ searchParams }: PageProps<"/en">) {
  return stockMetadata("en", readTab((await searchParams).tab));
}

export default async function Page({ searchParams }: PageProps<"/en">) {
  return <StockPage locale="en" tab={readTab((await searchParams).tab)} />;
}
