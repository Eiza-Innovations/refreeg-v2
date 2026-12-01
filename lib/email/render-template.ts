import fs from "fs";
import path from "path";
import Handlebars from "handlebars";
import type { TemplateDelegate } from "handlebars";

const TEMPLATE_DIR = path.join(process.cwd(), "services", "templates");

// Compiled once per process: an announcement renders thousands of times.
const compiled = new Map<string, TemplateDelegate>();

/** Renders services/templates/<name>.html with Handlebars (values are escaped). */
export function renderTemplate(
  templateName: string,
  context: Record<string, unknown>,
): string {
  if (!/^[a-z0-9-]+$/i.test(templateName)) {
    throw new Error("Invalid email template name");
  }
  let template = compiled.get(templateName);
  if (!template) {
    const templatePath = path.join(TEMPLATE_DIR, `${templateName}.html`);
    template = Handlebars.compile(fs.readFileSync(templatePath, "utf-8"));
    if (process.env.NODE_ENV === "production") {
      compiled.set(templateName, template);
    }
  }
  return template(context);
}
