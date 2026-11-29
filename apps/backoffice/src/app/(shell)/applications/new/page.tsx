import { redirect } from "next/navigation";

/** Old link and the sidebar shortcut: New application is a sheet on the Applications page. */
export default function NewApplicationPage() {
  redirect("/applications?new=1");
}
