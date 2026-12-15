import StockPage, { readTab, stockMetadata } from "../StockPage";

export async function generateMetadata({ searchParams }: PageProps<"/">) {
  return stockMetadata("id", readTab((await searchParams).tab));
}

export default async function Page({ searchParams }: PageProps<"/">) {
  return <StockPage locale="id" tab={readTab((await searchParams).tab)} />;
}
