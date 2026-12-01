import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Heading, P } from "@/components/marketing/Typography";

export const metadata = {
  title: "Email preferences | RefreeG",
  robots: { index: false },
};

const copy = {
  confirm: {
    title: "Stop announcement emails?",
    body: "You will stop getting news and announcements from RefreeG. Receipts, sign-in codes and account emails still arrive.",
    action: "unsubscribe",
    button: "Unsubscribe",
  },
  unsubscribed: {
    title: "You are unsubscribed",
    body: "You won't get announcements from RefreeG anymore. Changed your mind?",
    action: "resubscribe",
    button: "Resubscribe",
  },
  resubscribed: {
    title: "You are subscribed again",
    body: "You will get RefreeG announcements again. You can stop them any time from the link in each email.",
    action: null,
    button: null,
  },
} as const;

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ u?: string; t?: string; done?: string }>;
}) {
  const { u = "", t = "", done } = await searchParams;
  const state =
    done === "unsubscribed" || done === "resubscribed" ? done : "confirm";
  const { title, body, action, button } = copy[state];
  const formAction = `/api/mail/unsubscribe?${new URLSearchParams({ u, t })}`;

  return (
    <div className="min-h-screen bg-cream px-4 py-16 sm:px-6">
      <Card variant="surface" className="mx-auto max-w-lg shadow-none">
        <CardContent className="space-y-4 p-8">
          <Eyebrow className="text-ink/45">Email preferences</Eyebrow>
          <Heading as="h1" size="subsection">
            {title}
          </Heading>
          <P className="text-ink/70">{body}</P>
          <div className="flex flex-wrap gap-3">
            {action && (
              <form method="post" action={formAction}>
                <input type="hidden" name="action" value={action} />
                <Button type="submit" variant="ink">
                  {button}
                </Button>
              </form>
            )}
            <Button asChild variant="surface">
              <Link href="/">Go to RefreeG</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
