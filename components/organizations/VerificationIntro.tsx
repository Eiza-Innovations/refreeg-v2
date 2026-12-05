import { Heading, P } from "@/components/marketing/Typography";
import { Eyebrow } from "@/components/ui/eyebrow";

export function VerificationIntro() {
  return (
    <>
      <Eyebrow>Organisation verification</Eyebrow>
      <Heading as="h1" size="subsection" className="mt-2 font-medium">
        Verify your organisation
      </Heading>
      <P className="mt-3 text-ink/70">
        Upload your registration documents and director IDs. Reviews take about
        2 working days.
      </P>
    </>
  );
}
