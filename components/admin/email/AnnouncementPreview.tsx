"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { FieldError } from "@/components/ui/field-error";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAnnouncementPreview } from "@/hooks/use-email-admin";
import { cn } from "@/lib/utils";
import type { AnnouncementPreviewProps } from "@/types/email-types";
import { P, Span } from "@/components/marketing/Typography";

export function AnnouncementPreview({
  title,
  blocks,
  recentlySent,
}: AnnouncementPreviewProps) {
  const [width, setWidth] = useState("desktop");
  const { html, error, isFetching } = useAnnouncementPreview(title, blocks);

  return (
    <div className="space-y-4">
      <Card variant="surface">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>
              Preview · with your details{isFetching ? " · updating" : ""}
            </Eyebrow>
            <Tabs value={width} onValueChange={setWidth}>
              <TabsList variant="pill">
                <TabsTrigger variant="pill" value="desktop">
                  Desktop
                </TabsTrigger>
                <TabsTrigger variant="pill" value="mobile">
                  Mobile
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <FieldError message={error} />
          {/* No allow-scripts: the email is shown, never run. */}
          <iframe
            title="Email preview"
            sandbox="allow-popups"
            srcDoc={html ?? ""}
            className={cn(
              "mx-auto h-[640px] rounded-lg border border-hairline bg-cream",
              width === "mobile" ? "w-[375px] max-w-full" : "w-full",
            )}
          />
          <P className="text-xs text-ink/50">
            Unfinished blocks are left out of the preview until they are filled
            in.
          </P>
        </CardContent>
      </Card>
      <Card variant="surface">
        <CardContent className="space-y-3 p-5">
          <Eyebrow>Recently sent</Eyebrow>
          {recentlySent.length === 0 ? (
            <P className="text-ink/50">Nothing sent yet.</P>
          ) : (
            <ul className="space-y-2">
              {recentlySent.map((item) => (
                <li
                  key={item.id}
                  className="flex items-baseline justify-between gap-3 text-sm"
                >
                  <Span className="truncate text-ink">{item.title}</Span>
                  <Span className="shrink-0 font-medium text-ink/70">
                    {item.sentCount.toLocaleString()} sent
                  </Span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
