import type { ReactNode } from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ComposeAnnouncement } from "@/components/admin/email/ComposeAnnouncement";
import { TriggersTable } from "@/components/admin/email/TriggersTable";
import { AnnouncementHistory } from "@/components/admin/email/AnnouncementHistory";
import {
  getEmailTriggers,
  setEmailTrigger,
} from "@/actions/admin/email-actions";
import {
  cancelAnnouncement,
  createAnnouncement,
  updateAnnouncement,
} from "@/actions/admin/email-announcement-actions";
import {
  getAnnouncement,
  getAnnouncements,
  getAudienceReach,
} from "@/actions/admin/email-announcement-read-actions";
import {
  previewAnnouncement,
  sendTestAnnouncement,
} from "@/actions/admin/email-announcement-preview-actions";
import {
  deleteSavedAudience,
  getSavedAudiences,
  saveAudience,
} from "@/actions/admin/email-audience-actions";
import { spec } from "../helpers/audience";

jest.mock("@/actions/admin/email-actions", () => ({
  getEmailTriggers: jest.fn(),
  setEmailTrigger: jest.fn(),
}));
jest.mock("@/actions/admin/email-announcement-actions", () => ({
  cancelAnnouncement: jest.fn(),
  createAnnouncement: jest.fn(),
  updateAnnouncement: jest.fn(),
}));
jest.mock("@/actions/admin/email-announcement-read-actions", () => ({
  getAnnouncement: jest.fn(),
  getAnnouncements: jest.fn(),
  getAudienceReach: jest.fn(),
}));
jest.mock("@/actions/admin/email-announcement-preview-actions", () => ({
  previewAnnouncement: jest.fn(),
  sendTestAnnouncement: jest.fn(),
}));
jest.mock("@/actions/admin/email-audience-actions", () => ({
  deleteSavedAudience: jest.fn(),
  getSavedAudiences: jest.fn(),
  saveAudience: jest.fn(),
}));

const mocks = {
  cancel: cancelAnnouncement as jest.Mock,
  detail: getAnnouncement as jest.Mock,
  preview: previewAnnouncement as jest.Mock,
  update: updateAnnouncement as jest.Mock,
  create: createAnnouncement as jest.Mock,
  list: getAnnouncements as jest.Mock,
  reach: getAudienceReach as jest.Mock,
  triggers: getEmailTriggers as jest.Mock,
  test: sendTestAnnouncement as jest.Mock,
  setTrigger: setEmailTrigger as jest.Mock,
  saved: getSavedAudiences as jest.Mock,
  saveAudience: saveAudience as jest.Mock,
  deleteAudience: deleteSavedAudience as jest.Mock,
};

const wrap = (ui: ReactNode) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
};

const announcement = (overrides = {}) => ({
  id: "a1",
  title: "Give to all 13 launch",
  audience: "all_users",
  audienceSpec: spec(),
  status: "sent",
  scheduledAt: "2026-11-14T09:00:00.000Z",
  completedAt: "2026-11-14T09:05:00.000Z",
  recipientCount: 10,
  sentCount: 9,
  failedCount: 1,
  failureReason: null,
  ...overrides,
});

beforeEach(() => {
  mocks.reach.mockResolvedValue({
    success: true,
    data: { count: 3412, max: 10_000, unmatched: [] },
  });
  mocks.preview.mockResolvedValue({
    success: true,
    data: { html: "<p>rendered</p>" },
  });
  mocks.list.mockResolvedValue({ success: true, data: [] });
  mocks.saved.mockResolvedValue({ success: true, data: [] });
  mocks.create.mockResolvedValue({ success: true, data: { id: "n1" } });
  mocks.test.mockResolvedValue({
    success: true,
    data: { email: "admin@refreeg.com" },
  });
});

const fill = (title = "Proof is required", heading = "Upload it by 1 Dec.") => {
  fireEvent.change(screen.getByLabelText("Subject"), {
    target: { value: title },
  });
  fireEvent.change(screen.getByLabelText("Heading"), {
    target: { value: heading },
  });
};

const compose = (props = {}) =>
  wrap(
    <ComposeAnnouncement
      editingId={null}
      onDone={jest.fn()}
      onStopEditing={jest.fn()}
      {...props}
    />,
  );

const confirmSend = async (button = "Send now", confirm = button) => {
  fireEvent.click(screen.getByRole("button", { name: button }));
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: confirm }));
};

// Radix menus open from the keyboard in jsdom, not from a synthetic click.
const addBlock = async (type: string) => {
  fireEvent.keyDown(screen.getByRole("button", { name: "Add block" }), {
    key: "Enter",
  });
  fireEvent.click(await screen.findByRole("menuitem", { name: type }));
};

describe("ComposeAnnouncement", () => {
  it("shows how many people the audience reaches", async () => {
    compose();
    expect(await screen.findByText("3,412 people")).toBeInTheDocument();
    expect(mocks.reach).toHaveBeenCalledWith(spec());
  });

  it("says '1 person', not '1 people', for a single recipient", async () => {
    mocks.reach.mockResolvedValue({
      success: true,
      data: { count: 1, max: 10_000, unmatched: [] },
    });
    compose();
    expect(await screen.findByText("1 person")).toBeInTheDocument();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Send to 1 person?")).toBeInTheDocument();
  });

  it("starts with a heading and a personalised greeting", () => {
    compose();
    expect(screen.getByLabelText("Heading")).toHaveValue("");
    expect(screen.getByLabelText("Paragraph")).toHaveValue("Hi {first_name},");
  });

  it("shows the server-rendered email in the preview", async () => {
    compose();
    await waitFor(() => expect(mocks.preview).toHaveBeenCalled());
    expect(
      (screen.getByTitle("Email preview") as HTMLIFrameElement).srcdoc,
    ).toContain("rendered");
  });

  it("lists recently sent announcements beside the preview", async () => {
    mocks.list.mockResolvedValue({ success: true, data: [announcement()] });
    compose();
    expect(
      await screen.findByText("Give to all 13 launch"),
    ).toBeInTheDocument();
    expect(screen.getByText("9 sent")).toBeInTheDocument();
  });

  it("shows field errors under each block and sends nothing", () => {
    compose();
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    expect(screen.getByText("Add a subject")).toBeInTheDocument();
    expect(screen.getByText("Write a heading")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("clears a field's error as soon as it is edited", () => {
    compose();
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    fireEvent.change(screen.getByLabelText("Subject"), {
      target: { value: "x" },
    });
    expect(screen.queryByText("Add a subject")).not.toBeInTheDocument();
  });

  it("adds buttons with their own links, and sends them in order", async () => {
    compose();
    await screen.findByText("3,412 people");
    fill();
    for (const [label, url] of [
      ["Give now", "/causes"],
      ["Read the blog", "https://blog.refreeg.com"],
    ]) {
      await addBlock("Button");
      const labels = screen.getAllByLabelText("Button text");
      fireEvent.change(labels.at(-1)!, { target: { value: label } });
      fireEvent.change(screen.getAllByLabelText("Opens").at(-1)!, {
        target: { value: url },
      });
    }
    await confirmSend();

    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    const sent = mocks.create.mock.calls[0][0];
    expect(sent.blocks.map((b: { type: string }) => b.type)).toEqual([
      "heading",
      "paragraph",
      "button",
      "button",
    ]);
    expect(sent.blocks[3]).toMatchObject({
      label: "Read the blog",
      url: "https://blog.refreeg.com",
    });
  });

  it("refuses a button link that is not https or a RefreeG path", async () => {
    compose();
    fill();
    await addBlock("Button");
    fireEvent.change(screen.getByLabelText("Button text"), {
      target: { value: "Go" },
    });
    fireEvent.change(screen.getByLabelText("Opens"), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    expect(
      screen.getByText("Use a link starting with https:// or /"),
    ).toBeInTheDocument();
  });

  it("moves and removes blocks", () => {
    compose();
    fireEvent.click(screen.getAllByRole("button", { name: "Move down" })[0]);
    const fields = screen.getAllByRole("textbox");
    expect(fields[1]).toHaveValue("Hi {first_name},");
    fireEvent.click(screen.getAllByRole("button", { name: "Remove block" })[0]);
    expect(screen.queryByLabelText("Paragraph")).not.toBeInTheDocument();
  });

  it("flags unknown merge tags", () => {
    compose();
    fill();
    fireEvent.change(screen.getByLabelText("Paragraph"), {
      target: { value: "Hi {frist_name}" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    expect(screen.getByText("Unknown tag {frist_name}")).toBeInTheDocument();
  });

  it("warns when a tag does not suit the audience", () => {
    compose();
    fireEvent.change(screen.getByLabelText("Paragraph"), {
      target: { value: "You raised {campaign_raised}" },
    });
    expect(
      screen.getByText(/empty value for: Campaign raised/),
    ).toBeInTheDocument();
  });

  it("blocks sending when the audience is over the limit", async () => {
    mocks.reach.mockResolvedValue({
      success: true,
      data: { count: 12_000, max: 10_000, unmatched: [] },
    });
    compose();
    expect(
      await screen.findByText(/over the limit of 10,000/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send now" })).toBeDisabled();
  });

  it("goes back without sending when the confirmation is cancelled", async () => {
    compose();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Go back" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(mocks.create).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Subject")).toHaveValue("Proof is required");
  });

  it("clears the form and hands over after a successful send", async () => {
    const onDone = jest.fn();
    compose({ onDone });
    fill();
    await confirmSend();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(screen.getByLabelText("Subject")).toHaveValue("");
  });

  it("keeps the form and shows the server's error when sending fails", async () => {
    mocks.create.mockResolvedValue({ success: false, error: "db down" });
    compose();
    fill();
    await confirmSend();
    expect(await screen.findByText("db down")).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveValue("Proof is required");
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
  });

  it("asks for a time when Schedule is chosen without one", () => {
    compose();
    fill();
    fireEvent.click(screen.getByRole("radio", { name: "Schedule" }));
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    expect(screen.getByText("Pick a time to send")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("schedules for a future time, sending it as an ISO date", async () => {
    compose();
    fill();
    fireEvent.click(screen.getByRole("radio", { name: "Schedule" }));
    fireEvent.change(screen.getByLabelText("Send at"), {
      target: { value: "2099-01-01T10:00" },
    });
    await confirmSend("Schedule");
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    const sent = mocks.create.mock.calls[0][0];
    expect(sent.sendLater).toBe(true);
    expect(sent.sendAt).toBe(new Date("2099-01-01T10:00").toISOString());
  });

  it("loads a scheduled announcement for editing and saves it in place", async () => {
    mocks.detail.mockResolvedValue({
      success: true,
      data: {
        id: "s1",
        audience: spec({ base: "donors", filters: { location: "Lagos" } }),
        title: "Christmas drive",
        blocks: [{ id: "p", type: "paragraph", text: "Hi {first_name}" }],
        scheduledAt: "2099-12-24T09:00:00.000Z",
        status: "scheduled",
      },
    });
    mocks.update.mockResolvedValue({ success: true, data: { id: "s1" } });
    compose({ editingId: "s1" });
    expect(
      await screen.findByDisplayValue("Christmas drive"),
    ).toBeInTheDocument();
    expect(screen.getByText("Edit scheduled announcement")).toBeInTheDocument();
    await confirmSend("Save schedule", "Schedule");
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update.mock.calls[0][0]).toBe("s1");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("sends a test to the admin only after validating", async () => {
    compose();
    fireEvent.click(screen.getByRole("button", { name: "Send test to me" }));
    expect(mocks.test).not.toHaveBeenCalled();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Send test to me" }));
    await waitFor(() => expect(mocks.test).toHaveBeenCalledTimes(1));
    expect(mocks.test.mock.calls[0][0]).toMatchObject({
      title: "Proof is required",
      audience: spec(),
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("TriggersTable", () => {
  const rows = [
    {
      key: "donation",
      label: "Donation received or sent",
      audience: "Donor and campaign owner",
      required: true,
      enabled: true,
    },
    {
      key: "proof_posted",
      label: "Proof of delivery posted",
      audience: "All donors to the campaign",
      required: false,
      enabled: true,
    },
    {
      key: "bounty",
      label: "Bounty approved, changes requested or rejected",
      audience: "Campaign owner",
      required: false,
      enabled: false,
    },
  ];

  beforeEach(() => {
    mocks.triggers.mockResolvedValue({ success: true, data: rows });
    mocks.setTrigger.mockResolvedValue({ success: true });
  });

  it("lists each event with who it goes to", async () => {
    wrap(<TriggersTable />);
    expect(
      await screen.findByText("Donation received or sent"),
    ).toBeInTheDocument();
    expect(screen.getByText("Donor and campaign owner")).toBeInTheDocument();
    expect(screen.getByText("All donors to the campaign")).toBeInTheDocument();
  });

  it("shows required events as Required, with no switch to turn them off", async () => {
    wrap(<TriggersTable />);
    await screen.findByText("Donation received or sent");
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Donation received or sent/ }),
    ).not.toBeInTheDocument();
  });

  it("reflects which switchable events are on", async () => {
    wrap(<TriggersTable />);
    await screen.findByText("Donation received or sent");
    expect(
      screen.getByRole("switch", { name: /Proof of delivery posted/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("switch", { name: /Bounty approved/ }),
    ).not.toBeChecked();
  });

  it("saves a switch the moment it is flipped", async () => {
    wrap(<TriggersTable />);
    await screen.findByText("Donation received or sent");
    fireEvent.click(
      screen.getByRole("switch", { name: /Proof of delivery posted/ }),
    );
    await waitFor(() =>
      expect(mocks.setTrigger).toHaveBeenCalledWith("proof_posted", false),
    );
    fireEvent.click(screen.getByRole("switch", { name: /Bounty approved/ }));
    await waitFor(() =>
      expect(mocks.setTrigger).toHaveBeenCalledWith("bounty", true),
    );
  });

  it("flips the switch at once, before the server has answered", async () => {
    let finish: (value: { success: boolean }) => void = () => {};
    mocks.setTrigger.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    wrap(<TriggersTable />);
    await screen.findByText("Donation received or sent");
    const toggle = () =>
      screen.getByRole("switch", { name: /Proof of delivery posted/ });

    fireEvent.click(toggle());

    await waitFor(() => expect(toggle()).not.toBeChecked());
    expect(toggle()).toBeDisabled();
    finish({ success: true });
    await waitFor(() => expect(toggle()).not.toBeDisabled());
  });

  it("puts the switch back when the server refuses the change", async () => {
    mocks.setTrigger.mockResolvedValue({
      success: false,
      error: "Admin access required",
    });

    mocks.triggers
      .mockResolvedValueOnce({ success: true, data: rows })
      .mockReturnValue(new Promise(() => {}));
    wrap(<TriggersTable />);
    await screen.findByText("Donation received or sent");
    const toggle = () =>
      screen.getByRole("switch", { name: /Proof of delivery posted/ });

    fireEvent.click(toggle());

    await waitFor(() => expect(mocks.setTrigger).toHaveBeenCalled());
    await waitFor(() => expect(toggle()).toBeChecked());
  });

  it("puts the switch back when the request itself fails", async () => {
    mocks.setTrigger.mockRejectedValue(new Error("network down"));

    mocks.triggers
      .mockResolvedValueOnce({ success: true, data: rows })
      .mockReturnValue(new Promise(() => {}));
    wrap(<TriggersTable />);
    await screen.findByText("Donation received or sent");
    const toggle = () =>
      screen.getByRole("switch", { name: /Proof of delivery posted/ });

    fireEvent.click(toggle());

    await waitFor(() => expect(mocks.setTrigger).toHaveBeenCalled());
    await waitFor(() => expect(toggle()).toBeChecked());
  });

  it("shows the server's error when loading fails", async () => {
    mocks.triggers.mockResolvedValue({
      success: false,
      error: "Admin or manager access required",
    });
    wrap(<TriggersTable />);
    expect(
      await screen.findByText("Admin or manager access required"),
    ).toBeInTheDocument();
  });
});

describe("AnnouncementHistory", () => {
  const onEdit = jest.fn();
  const scheduled = announcement({
    id: "a2",
    title: "Scheduled maintenance",
    audience: "donors",
    audienceSpec: spec({ base: "donors", filters: { location: "Lagos" } }),
    status: "scheduled",
    completedAt: null,
    recipientCount: 500,
    sentCount: 0,
    failedCount: 0,
  });

  it("offers Edit and Cancel only on scheduled rows", async () => {
    mocks.list.mockResolvedValue({
      success: true,
      data: [announcement(), scheduled],
    });
    wrap(<AnnouncementHistory onEdit={onEdit} />);
    await screen.findByText("Scheduled maintenance");
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledWith("a2");
  });

  it("cancels after confirming, and shows the server's refusal", async () => {
    mocks.list.mockResolvedValue({ success: true, data: [scheduled] });
    mocks.cancel.mockResolvedValue({
      success: false,
      error: "This announcement has already started sending or was cancelled",
    });
    wrap(<AnnouncementHistory onEdit={onEdit} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Cancel announcement" }),
    );
    await waitFor(() => expect(mocks.cancel).toHaveBeenCalledWith("a2"));
    expect(
      await within(dialog).findByText(/already started sending/),
    ).toBeInTheDocument();
  });

  it("shows why a send failed", async () => {
    mocks.list.mockResolvedValue({
      success: true,
      data: [
        announcement({ status: "failed", failureReason: "Over the limit" }),
      ],
    });
    wrap(<AnnouncementHistory onEdit={onEdit} />);
    expect(await screen.findByText("Over the limit")).toBeInTheDocument();
  });

  it("explains when nothing has been sent", async () => {
    wrap(<AnnouncementHistory onEdit={onEdit} />);
    expect(await screen.findByText("No announcements yet")).toBeInTheDocument();
  });

  it("lists announcements with status and delivery counts", async () => {
    mocks.list.mockResolvedValue({
      success: true,
      data: [
        announcement(),
        announcement({
          id: "a2",
          title: "Scheduled maintenance",
          audience: "donors",
          status: "scheduled",
          completedAt: null,
          recipientCount: 500,
          sentCount: 0,
          failedCount: 0,
        }),
      ],
    });
    wrap(<AnnouncementHistory onEdit={onEdit} />);

    expect(
      await screen.findByText("Give to all 13 launch"),
    ).toBeInTheDocument();
    expect(screen.getByText("sent")).toBeInTheDocument();
    expect(screen.getByText("9 of 10 · 1 failed")).toBeInTheDocument();
    expect(screen.getByText("Scheduled maintenance")).toBeInTheDocument();
    expect(screen.getByText("scheduled")).toBeInTheDocument();
    expect(screen.getByText("Donors")).toBeInTheDocument();
    expect(screen.getByText("0 of 500")).toBeInTheDocument();
  });

  it("shows the server's error when loading fails", async () => {
    mocks.list.mockResolvedValue({
      success: false,
      error: "Not authenticated",
    });
    wrap(<AnnouncementHistory onEdit={onEdit} />);
    expect(await screen.findByText("Not authenticated")).toBeInTheDocument();
  });
});
