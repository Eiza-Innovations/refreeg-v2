import { Suspense } from "react";
import { DropOffClient } from "./DropOffClient";

export const metadata = { title: "Drop-off points" };

export default function Page() {
  return (
    <Suspense>
      <DropOffClient />
    </Suspense>
  );
}
