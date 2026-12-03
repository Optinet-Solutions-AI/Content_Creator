import { redirect } from "next/navigation";

/** Create now lives on Home. Old links to /new land there. */
export default function NewRedirect() {
  redirect("/");
}
