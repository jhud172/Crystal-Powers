import { useEffect, useId, useRef } from "react";
import { Link } from "react-router-dom";
import "../../styles/pages/docks-workspace.css";

export type DocksView = "devices" | "reports" | "support" | "billing";
const sections = [
  { id: "devices", label: "Devices", to: "/account/dashboard/docks" },
  { id: "reports", label: "Reports", to: "/account/dashboard/docks?view=reports" },
  { id: "billing", label: "Billing", to: "/account/dashboard/billing" },
  { id: "support", label: "Support", to: "/account/dashboard/docks?view=support" }
] as const;

export function DocksWorkspaceNav({ active }: { active: DocksView }) {
  return <div className="docks-workspace-nav">
    <h2>Crystal Docks</h2>
    <nav aria-label="Crystal Docks dashboard">
      {sections.map(item => <Link to={item.to} key={item.id} preventScrollReset
        aria-current={active === item.id ? "page" : undefined}>{item.label}</Link>)}
    </nav>
  </div>;
}

export type DocksConfirmation = { title: string; text: string; label: string; action: () => void };
export function DocksConfirm({ confirmation, onDismiss }: { confirmation: DocksConfirmation; onDismiss: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const element = modal.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={modal} className="docks-confirm" aria-labelledby={id} aria-describedby={id + "-description"}
    onCancel={event => { event.preventDefault(); onDismiss(); }}>
    <h2 id={id}>{confirmation.title}</h2>
    <p id={id + "-description"}>{confirmation.text}</p>
    <div className="docks-workspace-actions">
      <button className="admin-secondary" type="button" onClick={onDismiss}>Cancel</button>
      <button className="docks-workspace-danger" type="button" onClick={() => {
        onDismiss();
        confirmation.action();
      }}>{confirmation.label}</button>
    </div>
  </dialog>;
}
