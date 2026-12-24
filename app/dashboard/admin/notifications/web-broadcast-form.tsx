"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function WebBroadcastForm() {
  const [form, setForm] = useState({ title: "", message: "", url: "" });
  const [requestId, setRequestId] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: async () => {
      const id = requestId ?? crypto.randomUUID();
      setRequestId(id);
      const res = await fetch("/api/admin/notifications/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, audience: "all", requestId: id }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      if (res.status === 202)
        throw new Error(
          "Broadcast already queued. Mobile delivery is still in progress or uncertain; retrying will not resend it.",
        );
      return result;
    },
    onSuccess: () => {
      setForm({ title: "", message: "", url: "" });
      setRequestId(null);
    },
  });
  const change = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setRequestId(null);
    send.reset();
  };
  return (
    <Card className="rounded-2xl border-hairline bg-surface shadow-none">
      <CardContent className="space-y-4 p-5">
        <h2 className="font-semibold text-ink">Push announcement</h2>
        <p className="text-sm text-ink/60">
          Send to registered mobile devices and opted-in browser subscribers.
        </p>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            send.mutate();
          }}
        >
          <label className="block text-sm text-ink">
            Title
            <Input
              required
              maxLength={120}
              value={form.title}
              onChange={(e) => change("title", e.target.value)}
            />
          </label>
          <label className="block text-sm text-ink">
            Message
            <Textarea
              required
              maxLength={500}
              value={form.message}
              onChange={(e) => change("message", e.target.value)}
            />
          </label>
          <label className="block text-sm text-ink">
            RefreeG link (optional)
            <Input
              value={form.url}
              placeholder="/dashboard"
              onChange={(e) => change("url", e.target.value)}
            />
          </label>
          {send.error && (
            <p role="alert" className="text-sm text-rust">
              {send.error.message}
            </p>
          )}
          {send.isSuccess && (
            <p role="status" className="text-sm text-forest">
              Broadcast queued.
            </p>
          )}
          <Button
            type="submit"
            disabled={
              send.isPending || !form.title.trim() || !form.message.trim()
            }
          >
            {send.isPending ? "Sending…" : "Send announcement"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
