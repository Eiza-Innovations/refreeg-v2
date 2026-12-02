import { useState } from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AudienceField } from "@/components/admin/email/AudienceField";
import {
  deleteSavedAudience,
  getSavedAudiences,
  saveAudience,
} from "@/actions/admin/email-audience-actions";
import type { AudienceSpec } from "@/types/email-audience-types";
import { spec } from "../helpers/audience";

jest.mock("@/actions/admin/email-audience-actions", () => ({
  deleteSavedAudience: jest.fn(),
  getSavedAudiences: jest.fn(),
  saveAudience: jest.fn(),
}));

const mocks = {
  saved: getSavedAudiences as jest.Mock,
  save: saveAudience as jest.Mock,
  remove: deleteSavedAudience as jest.Mock,
};

function Harness({
  initial = spec(),
  onChange = jest.fn(),
  errors = {},
  unmatched = [],
}: {
  initial?: AudienceSpec;
  onChange?: (next: AudienceSpec) => void;
  errors?: Partial<Record<string, string>>;
  unmatched?: string[];
}) {
  const [current, setCurrent] = useState(initial);
  return (
    <AudienceField
      spec={current}
      reach={12}
      unmatched={unmatched}
      errors={errors}
      onChange={(next) => {
        setCurrent(next);
        onChange(next);
      }}
    />
  );
}

const renderField = (props: Parameters<typeof Harness>[0] = {}) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Harness {...props} />
    </QueryClientProvider>,
  );

const lagosDonors = spec({
  base: "donors",
  filters: { location: "Lagos" },
  excludeGroups: ["campaign_owners"],
});

// Radix menus open from the keyboard in jsdom, not from a synthetic click.
const openMenu = (name: string) =>
  fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" });

beforeEach(() => {
  mocks.saved.mockResolvedValue({ success: true, data: [] });
  mocks.save.mockResolvedValue({ success: true, data: { id: "s1" } });
  mocks.remove.mockResolvedValue({ success: true });
});

describe("AudienceField", () => {
  it("shows the reach and uses the new-design select", () => {
    renderField();
    expect(screen.getByText("12 people")).toBeInTheDocument();
    const trigger = screen.getByRole("combobox", { name: "Audience" });
    expect(trigger.className).toContain("rounded-xl");
    expect(trigger.className).toContain("border-hairline");
    expect(trigger.className).not.toContain("bg-background");
  });

  it("shows an address box only for the specific-people audience", () => {
    const view = renderField();
    expect(screen.queryByLabelText("Email addresses")).not.toBeInTheDocument();
    view.unmount();
    renderField({ initial: spec({ base: "specific_people" }) });
    expect(screen.getByLabelText("Email addresses")).toBeInTheDocument();
  });

  it("reads one or ten pasted addresses, lets you keep typing, and offers no group to leave out for it", () => {
    const onChange = jest.fn();
    renderField({ initial: spec({ base: "specific_people" }), onChange });
    const box = screen.getByLabelText("Email addresses");
    fireEvent.change(box, { target: { value: "One@x.com" } });
    expect(onChange).toHaveBeenLastCalledWith(
      spec({ base: "specific_people", includeEmails: ["one@x.com"] }),
    );
    const ten = Array.from({ length: 10 }, (_, i) => `u${i}@x.com`);
    fireEvent.change(box, { target: { value: ten.join(",\n") } });
    expect(onChange).toHaveBeenLastCalledWith(
      spec({ base: "specific_people", includeEmails: ten }),
    );
    fireEvent.change(box, { target: { value: "a@b.com, " } });
    expect(box).toHaveValue("a@b.com, ");
    fireEvent.click(screen.getByRole("button", { name: /Narrow audience/ }));
    expect(
      screen.queryByRole("checkbox", { name: "Specific people" }),
    ).not.toBeInTheDocument();
  });

  it("tells you which addresses will not receive it, and why", () => {
    renderField({
      initial: spec({
        base: "specific_people",
        includeEmails: ["amaka@x.com", "ghost@x.com"],
      }),
      unmatched: ["ghost@x.com"],
    });
    expect(screen.getByText("1 of these won't receive it")).toBeInTheDocument();
    expect(screen.getByText(/ghost@x\.com\./)).toBeInTheDocument();
    expect(screen.getByText(/not a RefreeG account/)).toBeInTheDocument();
  });

  it("shows the server's problem with the list under the box", () => {
    renderField({
      initial: spec({ base: "specific_people" }),
      errors: { "audience.includeEmails": "Add at least one email address" },
    });
    expect(
      screen.getByText("Add at least one email address"),
    ).toBeInTheDocument();
  });

  it("keeps the narrowing panel closed until asked, and then shows every filter", () => {
    renderField();
    expect(
      screen.queryByLabelText("Location contains"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Narrow audience/ }));
    for (const label of [
      "Location contains",
      "Identity check",
      "Joined on or after",
      "Joined on or before",
      "Gave in the last (days)",
      "Gave at least (₦)",
      "Number of donations at least",
      "Has a live campaign",
      "Started a petition",
      "Signed a petition",
      "Has a wishlist",
      "Gave to a wishlist",
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("opens straight away, with a count, for an audience that is already narrowed", () => {
    renderField({ initial: lagosDonors });
    expect(screen.getByLabelText("Location contains")).toHaveValue("Lagos");
    expect(
      screen.getByRole("button", { name: /Narrow audience/ }),
    ).toHaveTextContent("2");
    expect(
      screen.getByText("Donors in Lagos, leaving out Campaign owners"),
    ).toBeInTheDocument();
  });

  it("opens the panel when a narrowed audience is loaded after the first render", () => {
    const view = renderField();
    expect(
      screen.queryByLabelText("Location contains"),
    ).not.toBeInTheDocument();
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <AudienceField
          spec={lagosDonors}
          reach={3}
          unmatched={[]}
          errors={{}}
          onChange={jest.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText("Location contains")).toHaveValue("Lagos");
  });

  it("writes filters into the audience and removes them when cleared", () => {
    const onChange = jest.fn();
    renderField({ onChange });
    fireEvent.click(screen.getByRole("button", { name: /Narrow audience/ }));

    fireEvent.change(screen.getByLabelText("Location contains"), {
      target: { value: "Abuja" },
    });
    fireEvent.change(screen.getByLabelText("Gave at least (₦)"), {
      target: { value: "50000" },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      spec({ filters: { location: "Abuja", minTotalDonated: 50000 } }),
    );

    fireEvent.change(screen.getByLabelText("Location contains"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Gave at least (₦)"), {
      target: { value: "" },
    });
    expect(onChange).toHaveBeenLastCalledWith(spec());
  });

  it("shows a filter's error under that filter", () => {
    renderField({
      initial: spec({
        filters: { joinedFrom: "2026-05-01", joinedTo: "2026-01-01" },
      }),
      errors: {
        "audience.filters.joinedTo":
          "End date must be on or after the start date",
      },
    });
    expect(
      screen.getByText("End date must be on or after the start date"),
    ).toBeInTheDocument();
  });

  it("leaves out groups, but never the starting group or everyone", () => {
    const onChange = jest.fn();
    renderField({ initial: spec({ base: "donors" }), onChange });
    fireEvent.click(screen.getByRole("button", { name: /Narrow audience/ }));
    expect(
      screen.queryByRole("checkbox", { name: "Donors" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "All users" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Campaign owners" }));
    expect(onChange).toHaveBeenLastCalledWith(
      spec({ base: "donors", excludeGroups: ["campaign_owners"] }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Campaign owners" }));
    expect(onChange).toHaveBeenLastCalledWith(spec({ base: "donors" }));
  });

  it("reads excluded addresses split by commas or lines, and lets you keep typing", () => {
    const onChange = jest.fn();
    renderField({ onChange });
    fireEvent.click(screen.getByRole("button", { name: /Narrow audience/ }));
    const box = screen.getByLabelText("Leave out these email addresses");
    fireEvent.change(box, { target: { value: "A@b.com, c@d.com;\ne@f.com" } });
    expect(onChange).toHaveBeenLastCalledWith(
      spec({ excludeEmails: ["a@b.com", "c@d.com", "e@f.com"] }),
    );
    fireEvent.change(box, { target: { value: "A@b.com, " } });
    expect(box).toHaveValue("A@b.com, ");
  });

  it("describes the audience and saves it under a name", async () => {
    renderField({ initial: lagosDonors });
    fireEvent.click(screen.getByRole("button", { name: "Save audience" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Donors in Lagos, leaving out Campaign owners"),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Name"), {
      target: { value: "Lagos donors" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save audience" }),
    );
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith({
        name: "Lagos donors",
        spec: lagosDonors,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("asks for a name and shows the server's error when saving fails", async () => {
    mocks.save.mockResolvedValue({
      success: false,
      error: "An audience with that name already exists",
    });
    renderField({ initial: lagosDonors });
    fireEvent.click(screen.getByRole("button", { name: "Save audience" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save audience" }),
    );
    expect(
      await within(dialog).findByText("Give this audience a name"),
    ).toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Name"), {
      target: { value: "Lagos donors" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save audience" }),
    );
    expect(
      await within(dialog).findByText(
        "An audience with that name already exists",
      ),
    ).toBeInTheDocument();
  });

  it("only offers Save audience once something is narrowed", () => {
    renderField();
    expect(
      screen.queryByRole("button", { name: "Save audience" }),
    ).not.toBeInTheDocument();
  });

  it("loads a saved audience into the form", async () => {
    mocks.saved.mockResolvedValue({
      success: true,
      data: [
        {
          id: "s1",
          name: "Lagos donors",
          spec: lagosDonors,
          createdAt: "2026-12-01T10:00:00Z",
        },
      ],
    });
    const onChange = jest.fn();
    renderField({ onChange });
    openMenu("Saved audiences");
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Lagos donors/ }),
    );
    expect(onChange).toHaveBeenLastCalledWith(lagosDonors);
    expect(await screen.findByLabelText("Location contains")).toHaveValue(
      "Lagos",
    );
  });

  it("tells you when nothing has been saved yet", async () => {
    renderField();
    openMenu("Saved audiences");
    expect(await screen.findByText(/Nothing saved yet/)).toBeInTheDocument();
  });

  it("deletes a saved audience only after confirming", async () => {
    mocks.saved.mockResolvedValue({
      success: true,
      data: [
        {
          id: "s1",
          name: "Lagos donors",
          spec: lagosDonors,
          createdAt: "2026-12-01T10:00:00Z",
        },
      ],
    });
    renderField();
    openMenu("Saved audiences");
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete Lagos donors" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    // The saved-audiences list closes instead of sitting behind the dialog.
    expect(screen.queryByText("Use a saved audience")).not.toBeInTheDocument();
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete audience" }),
    );
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("s1"));
  });
});
