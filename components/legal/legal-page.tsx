import Link from "next/link";
import { Heading, P, Small } from "@/components/marketing/Typography";
import { Card } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { DATA_RETENTION_POLICY } from "@/lib/config/retention";
import type { LegalPageProps } from "@/types/legal-types";

const linkStyle = "text-blue-accent underline underline-offset-2";
const support = DATA_RETENTION_POLICY.SUPPORT_EMAIL;

export function LegalPage({
  title,
  updated,
  sections,
  children,
}: LegalPageProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <Eyebrow>Legal</Eyebrow>
      <Heading as="h1" className="mt-3">
        {title}
      </Heading>
      <Small className="mt-3 block">
        Last updated {updated} · Eiza Innovations Limited (RC 8032815)
      </Small>
      <P className="mt-6 leading-7 text-ink/80">{children}</P>
      <P className="mt-3 text-sm">
        Contact{" "}
        <a className={linkStyle} href={`mailto:${support}`}>
          {support}
        </a>
      </P>
      <nav aria-label="Contents" className="mt-6">
        <ol className="grid list-decimal gap-2 pl-5 text-sm sm:grid-cols-2 sm:gap-x-10">
          {sections.map(({ id, title }) => (
            <li key={id}>
              <a className={linkStyle} href={`#${id}`}>
                {title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="mt-10 space-y-6">
        {sections.map(({ id, title, body, points }, index) => (
          <section key={id} id={id} className="scroll-mt-24">
            <Card variant="surface" className="p-6 sm:p-8">
              <Heading size="card">
                {index + 1}. {title}
              </Heading>
              {body.map((paragraph, position) => (
                <P
                  key={position}
                  className="mt-3 text-sm leading-7 text-ink/80"
                >
                  {paragraph}
                </P>
              ))}
              {points && (
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-ink/80">
                  {points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        ))}
      </div>
      <nav
        aria-label="Related policies"
        className="mt-8 flex flex-wrap gap-5 text-sm"
      >
        <Link className={linkStyle} href="/terms">
          Terms of service
        </Link>
        <Link className={linkStyle} href="/privacy">
          Privacy policy
        </Link>
        <Link className={linkStyle} href="/delete-account">
          Account deletion
        </Link>
        <Link className={linkStyle} href="/crowdfund/fees">
          Fee policy
        </Link>
      </nav>
    </main>
  );
}
