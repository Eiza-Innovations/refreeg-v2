"use client";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { useEffect, useRef } from "react";
import type { UserSearchProps } from "@/types/role-types";

export function UserSearch({ defaultValue }: UserSearchProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  // Wait for a pause in typing before navigating: each change is a server
  // render, and a new search always starts back on the first page.
  const handleSearch = (value: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set("search", value);
      } else {
        params.delete("search");
      }
      params.delete("page");
      router.push(`?${params.toString()}`);
    }, 350);
  };

  return (
    <form className="relative w-full md:w-64">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
      <Input
        name="search"
        placeholder="Search users..."
        aria-label="Search users"
        className="h-9 border-hairline bg-surface pl-9 placeholder:text-ink/40 focus-visible:ring-ink/20"
        defaultValue={defaultValue}
        onChange={(e) => handleSearch(e.target.value)}
      />
    </form>
  );
}
