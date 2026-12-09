import { useSeo } from "./useSeo";

export default function SeoHead({ page }) {
  useSeo(page);
  return null;
}
