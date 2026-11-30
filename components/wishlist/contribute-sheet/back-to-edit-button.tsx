"use client";

export function BackToEditButton({
  busy,
  onBack,
}: {
  busy: boolean;
  onBack: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onBack}
      className="mt-3 w-full text-center text-[13px] font-semibold text-blue-accent hover:underline disabled:pointer-events-none disabled:opacity-50"
    >
      Back to edit
    </button>
  );
}
