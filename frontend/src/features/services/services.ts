export type SelectOption = {
  value: string;
  title: string;
  pence: number | null;
  note: string;
  description: string;
  points: string[];
};

const currency = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export const pounds = (pence: number) => currency.format(pence / 100);

// Calculate in whole pence. A custom price remains unknown throughout the journey.
function priceOptions(items: SelectOption[]) {
  return items.map(item => ({ ...item, price: item.pence === null ? "Custom" : pounds(item.pence) }));
}

export const packages = priceOptions([
  { value: "Basic", title: "Starter site foundation", pence: 34999, note: "one-time build", description: "A first website for a small business that needs to explain its services and take enquiries.", points: ["Up to 3 core pages", "Responsive layout across mobile, tablet and desktop", "Contact form setup"] },
  { value: "Starter", title: "Stronger business presence", pence: 49999, note: "one-time build", description: "A website for a business that needs separate pages for its services, work and contact details.", points: ["Up to 5 pages", "Improved content structure and service sections", "Responsive design with enquiry form"] },
  { value: "Standard", title: "Balanced premium build", pence: 74999, note: "one-time build", description: "For businesses that need visitors to compare services and request a quote.", points: ["Up to 7 pages with stronger visual consistency", "Custom section styling and service-led layout", "Contact and lead capture forms"] },
  { value: "Experienced", title: "Advanced business structure", pence: 99999, note: "one-time build", description: "For longer customer journeys, more detailed enquiry forms or a connection to a business tool.", points: ["Up to 10 pages with deeper custom layout planning", "Advanced forms or clearer enquiry sections", "Integration support for core business tools"] },
  { value: "Multi Grade", title: "Larger custom scope", pence: 149999, note: "highest tier", description: "For a larger site with several sections, different audiences or multiple forms.", points: ["12+ pages or multiple service and content sections", "Advanced structure mapping and bespoke page planning", "Multiple forms, flows, or business integrations"] },
  { value: "Custom Quote", title: "Tailored project scope", pence: null, note: "scoped to brief", description: "Ask James for a quote if your project falls between packages or needs something different.", points: ["Flexible page count and layout planning", "Quoted around the real scope and features", "Ideal for bespoke or in-between builds"] }
]);

export const additions = priceOptions([
  { value: "Basic logo creation", title: "Basic logo creation", pence: 2499, note: "identity starter", description: "A clean concept logo for projects that still need a starting identity.", points: [] },
  { value: "Refined logo design", title: "Refined logo design", pence: 4999, note: "polished identity", description: "A sharper pass for a more polished logo direction and better shape balance.", points: [] },
  { value: "Full branding pack", title: "Full branding pack", pence: 8999, note: "brand system", description: "Colour direction, supporting identity assets, and a stronger visual system around the site.", points: [] },
  { value: "Business card design", title: "Business card design", pence: 1999, note: "print handover", description: "A clean card layout aligned to the website style and ready for print handover.", points: [] },
  { value: "Content polishing / copy refinement", title: "Content polishing / copy refinement", pence: 3999, note: "copy pass", description: "Tighten existing wording so the offer reads more clearly and professionally.", points: [] },
  { value: "Full copywriting support", title: "Full copywriting support", pence: 11999, note: "copy build", description: "Stronger written content support for service pages, calls to action, and page structure.", points: [] },
  { value: "Advanced booking form", title: "Advanced booking form", pence: 6999, note: "lead capture", description: "A more capable enquiry or booking flow for better lead capture and clearer intake.", points: [] },
  { value: "Blog setup and styling", title: "Blog setup and styling", pence: 4499, note: "content area", description: "A styled content area ready for updates, news, or ongoing publishing.", points: [] },
  { value: "Testimonials / reviews section", title: "Testimonials / reviews section", pence: 2999, note: "trust block", description: "Present genuine customer reviews that you have permission to publish.", points: [] },
  { value: "Additional page", title: "Additional page", pence: 5999, note: "scope extra", description: "Extend the structure with another page where the package scope needs more room.", points: [] },
  { value: "Other", title: "Other", pence: null, note: "manual scope", description: "Add a custom addition manually if the requirement does not fit the fixed list.", points: [] }
]);

export const maintenanceOptions = priceOptions([
  { value: "Basic Maintenance", title: "Essential coverage", pence: 999, note: "per month", description: "Support with hosting connections and routine issues within your agreed plan.", points: ["Hosting support and connection checks", "Domain and uptime guidance", "Core support for a smaller live site"] },
  { value: "Standard Maintenance", title: "Ongoing updates", pence: 1999, note: "per month", description: "The balanced support plan for edits, routine updates, and a business site that stays actively used.", points: ["Everything in Basic", "Small text and image edits", "Routine support and update handling"] },
  { value: "Premium Maintenance", title: "Priority support", pence: 2999, note: "per month", description: "Support for sites with regular changes, with priorities and response arrangements agreed for your project.", points: ["Everything in Standard", "Prioritised changes and agreed response arrangements", "Better suited to evolving live sites"] }
]);
