import type { ReactNode } from "react";
export function ProfilePageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      {children}
    </div>
  );
}
