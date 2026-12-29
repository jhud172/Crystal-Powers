import { usePrivacyPublication } from "../features/privacy/PrivacyPublication";
import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { usePageMetadata } from "../hooks/usePageMetadata";
const pages: Record<string, [string, string]> = {
  "/": ["Crystal Powers | Websites, apps & digital experiences", "Independent design and development by James. Distinctive websites, apps and bespoke systems, thoughtfully built around your business."],
  "/about": ["Meet James | Crystal Powers", "Meet James, founder of Crystal Powers, and explore his independent design and development studio."],
  "/services": ["Websites, apps & bespoke systems | Crystal Powers", "Explore website packages, application development, custom digital systems and ongoing support from Crystal Powers."],
  "/services/websites": ["Websites for service businesses | Crystal Powers", "Plan a service website with James. See a published project, compare packages and choose how customers can get in touch."],
  "/services/apps": ["Customer apps and portals | Crystal Powers", "Explore how an app can help customers request appointments, check progress and make changes. Try a working example and discuss a quote."],
  "/services/systems": ["Bespoke business systems | Crystal Powers", "See how a team can review incoming work, agree changes and keep customers informed. Explore a working example and plan a bespoke system."],
  "/examples/booking": ["Interactive booking example | Crystal Powers", "Try a sample photography booking from both sides. Request a time, review it as the studio and see the customer’s confirmation."],
  "/examples/workflow": ["Interactive workflow example | Crystal Powers", "Try running a fictional print studio. Review a proof, request a change and send an approved job to press."],
  "/portfolio": ["Selected projects | Crystal Powers", "Explore published Crystal Powers projects and the decisions behind their design and development."],
  "/support": ["Support & maintenance | Crystal Powers", "Help with website updates, fixes, maintenance and the next chapter after launch."],
  "/contact": ["Start a project | Crystal Powers", "Tell James about your next website, app or digital project. Work directly with the founder of Crystal Powers."],
  "/docks": ["Crystal Docks for Windows | Crystal Powers", "Check your Windows 11 PC, understand what Crystal Docks finds and review supported repairs."],
  "/projects/docks": ["Crystal Docks for Windows | Crystal Powers", "Check your Windows 11 PC, understand what Crystal Docks finds and review supported repairs."],
  "/docks/support": ["Crystal Docks support | Crystal Powers", "Get help with the Windows app, your account or a Crystal Docks subscription."],
  "/accessibility": ["Accessibility | Crystal Powers", "Use the Crystal Powers website with appearance choices, reduced effects, keyboard controls and a way to report access problems."],
};
export function RouteMetadata() {
  const { pathname } = useLocation();
  const {ready}=usePrivacyPublication();
  const path = pathname.replace(/\/+$/, "") || "/";
  const indexable = Boolean(pages[path]) || (path === "/privacy" && ready === true);
  useEffect(() => {
    document.querySelector('meta[name="robots"]')?.setAttribute("content", indexable ? "index, follow" : "noindex, nofollow");
  }, [path, indexable]);
  const details = pages[path] ?? (path==="/privacy" ? (ready===true ? ["Privacy & your data | Crystal Powers","How Crystal Powers handles personal information, contact details and project communications."] : ["Page not found | Crystal Powers","This page is unavailable. Explore the studio, published work or contact James."]) : path === "/admin" || path.startsWith("/admin/") ? ["Owner studio | Crystal Powers", "Private project management."] : path === "/team" || path.startsWith("/team/") ? ["Team workspace | Crystal Powers", "Private team communication."] : path === "/client" || path.startsWith("/client/") ? ["Client workspace | Crystal Powers", "Private project progress and conversations."] : ["Crystal Powers", "Independent websites, apps and digital experiences."]);
  const account = path === "/docks/reports" || path === "/account/dashboard" || path.startsWith("/account/dashboard/");
  const productPage = path === "/docks" || path === "/projects/docks";
  usePageMetadata(account ? "Account dashboard | Crystal Powers" : details[0],
    account ? "Private account settings, products and workspaces." : details[1],
    productPage ? "/projects/docks" : path, productPage || path === "/docks/support" ? "/renders/docks/overview.png" : undefined);
  return null;
}
