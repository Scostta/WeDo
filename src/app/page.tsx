import { redirect } from "next/navigation";

/**
 * The app's start (and its icon's). The proxy sends it to the last group
 * opened; without one, this: the list of groups.
 */
export default function Home() {
  redirect("/grupos");
}
