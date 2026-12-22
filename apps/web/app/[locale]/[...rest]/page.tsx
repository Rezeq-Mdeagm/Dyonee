import { notFound } from "next/navigation";

/** Any address that isn't a page: our own "not found" page, in the person's language, instead of the bare built-in one. */
export default function Missing() {
  notFound();
}
