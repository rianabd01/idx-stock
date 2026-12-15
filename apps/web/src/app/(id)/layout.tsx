import { rootMetadata } from "@/lib/seo";
import DocumentLayout from "../DocumentLayout";

export const metadata = rootMetadata("id");

export default function IndonesianLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DocumentLayout locale="id">{children}</DocumentLayout>;
}
