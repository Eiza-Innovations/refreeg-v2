/** Token-based control styles in the new design: fields, selects, menus, dialogs, checkboxes. */
export const fieldClass =
  "rounded-xl border-hairline bg-surface text-ink shadow-none placeholder:text-ink/40 focus-visible:border-forest focus-visible:ring-forest/15 focus-visible:ring-offset-0";

/** `fieldClass` at the 44px height used by full-width form fields. */
export const largeFieldClass = `h-11 ${fieldClass}`;

export const selectTriggerClass =
  "rounded-xl border-hairline bg-surface text-ink shadow-none focus:border-forest focus:ring-forest/15 focus:ring-offset-0 data-[placeholder]:text-ink/40";

export const selectContentClass =
  "rounded-xl border-hairline bg-surface text-ink shadow-card";

export const selectItemClass =
  "rounded-lg focus:bg-bone focus:text-ink data-[state=checked]:font-semibold";

/** The ink checkbox used on the discover filters and anywhere a tick box appears. */
export const checkboxClass =
  "h-[18px] w-[18px] rounded-[5px] border-ink/25 data-[state=checked]:border-ink data-[state=checked]:bg-ink data-[state=checked]:text-ink-foreground";

/** A dropdown menu's floating list; items reuse `selectItemClass`. */
export const menuContentClass =
  "rounded-xl border-hairline bg-surface text-ink shadow-elevated";

/** Modal container for Dialog and AlertDialog. */
export const dialogContentClass =
  "rounded-3xl border-hairline bg-surface text-ink shadow-sheet sm:rounded-3xl";

/** Buttons in an AlertDialog footer, which otherwise fall back to the old navy look. */
export const dialogCancelClass =
  "border-hairline bg-surface text-ink hover:bg-bone";
export const dialogPrimaryClass = "bg-ink text-ink-foreground hover:bg-ink/90";
export const dialogDestructiveClass =
  "bg-rust text-rust-foreground hover:bg-rust/90";

/** react-day-picker class overrides in the new design (forest selection, hairline nav). */
export const calendarClassNames = {
  nav_button:
    "inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface p-0 text-ink opacity-70 hover:bg-bone hover:opacity-100",
  day: "h-9 w-9 rounded-lg p-0 font-normal text-ink hover:bg-bone aria-selected:opacity-100",
  day_selected:
    "!bg-ink !text-ink-foreground hover:!bg-ink hover:!text-ink-foreground focus:!bg-ink focus:!text-ink-foreground",
  day_today:
    "border border-forest/40 bg-bone text-ink aria-selected:border-ink aria-selected:bg-ink aria-selected:text-ink-foreground",
  day_disabled: "text-ink/30",
  head_cell: "w-9 rounded-md text-[0.8rem] font-normal text-ink/50",
  day_range_middle: "aria-selected:bg-bone aria-selected:text-ink",
};
