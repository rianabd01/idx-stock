import { rootMetadata } from "@/lib/seo";
import DocumentLayout from "../DocumentLayout";

export const metadata = rootMetadata("en");

export default function EnglishLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DocumentLayout locale="en">{children}</DocumentLayout>;
}
