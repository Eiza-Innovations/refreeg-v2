"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import type { CopyEmailProps } from "@/types/role-types";
import { toast } from "@/hooks/use-toast";

export function CopyEmail({ email }: CopyEmailProps) {
  const [copied, setCopied] = useState(false);

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      toast({
        title: "Email copied!",
        description: `${email} has been copied to clipboard.`,
      });

      // Reset the copied state after 2 seconds
      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch (err) {
      toast({
        title: "Failed to copy",
        description: "Could not copy email to clipboard.",
        variant: "destructive",
      });
    }
  };

  return (
    <span
      className="flex cursor-pointer items-center space-x-1 text-sm text-ink/50 transition-colors hover:text-ink"
      onClick={copyToClipboard}
      title="Click to copy email"
    >
      <span>{email}</span>
      {copied ? (
        <Check className="h-3 w-3 text-forest" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
    </span>
  );
}
