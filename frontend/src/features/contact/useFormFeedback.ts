import { useEffect, type RefObject } from "react";

export function focusEnquiryTarget(target: HTMLElement | null | undefined) {
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start", inline: "nearest" });
}

export function useFormFeedback(
  status: { success: boolean } | null,
  form: RefObject<HTMLFormElement | null>,
  feedback: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!status) return;
    const firstInvalid = !status.success ? form.current?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
    focusEnquiryTarget(firstInvalid ?? feedback.current);
  }, [status, form, feedback]);
}
