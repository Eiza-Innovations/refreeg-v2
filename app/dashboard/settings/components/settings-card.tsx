import { Heading, Span } from "@/components/marketing/Typography";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { SettingsCardProps } from "@/types/settings-types";

export function SettingsCard({
  children,
  title,
  description,
  icon: Icon,
  destructive,
}: SettingsCardProps) {
  return (
    <Card
      variant="surface"
      className={cn("rounded-2xl shadow-none", destructive && "border-rust/40")}
    >
      {title ? (
        <CardHeader className="space-y-1.5 p-5 sm:p-6">
          <Heading
            as="h2"
            size="card"
            className={cn(
              "flex items-center gap-2 font-semibold",
              destructive && "text-rust",
            )}
          >
            {Icon ? <Icon className="h-5 w-5" aria-hidden /> : null}
            {title}
          </Heading>
          {description ? (
            <Span className="block text-sm text-ink/60">{description}</Span>
          ) : null}
        </CardHeader>
      ) : null}
      <CardContent className={cn("p-5 sm:p-6", title && "pt-0 sm:pt-0")}>
        {children}
      </CardContent>
    </Card>
  );
}
