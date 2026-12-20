import type { HueKey } from "./theme";
import type { IconName } from "./ui";

export type Tool = { id: string; title: string; sub: string; href: string; icon: IconName; group: "Field" | "Reference" | "Training" | "Admin"; hue: HueKey };

/** Every tool, with the icon and color it uses everywhere (Tools grid, screen headers, Home). */
export const TOOLS: Tool[] = [
  { id: "reports", title: "Report Writer", sub: "Facts to narrative to signed PDF", href: "/reports", icon: "document-text", group: "Field", hue: "blue" },
  { id: "incidents", title: "Incident Guide", sub: "What to document, by call type", href: "/incidents", icon: "clipboard", group: "Field", hue: "violet" },
  { id: "diagram", title: "Diagrams", sub: "Crash and scene sketches", href: "/diagram", icon: "car-sport", group: "Field", hue: "cyan" },
  { id: "statements", title: "Statements", sub: "Witness and victim statements, signed", href: "/statements", icon: "create", group: "Field", hue: "rose" },
  { id: "scanner", title: "Scanner", sub: "Photograph documents to PDF", href: "/scanner", icon: "scan", group: "Field", hue: "green" },
  { id: "forms", title: "Forms", sub: "Templates and your own forms", href: "/forms", icon: "folder-open", group: "Field", hue: "slate" },
  { id: "law", title: "Law Lookup", sub: "Official law, kept current", href: "/law", icon: "library", group: "Reference", hue: "amber" },
  { id: "policies", title: "Policy Library", sub: "Your department's policies", href: "/policies", icon: "shield-checkmark", group: "Reference", hue: "cyan" },
  { id: "calc", title: "Calculators", sub: "Shift, overtime, dates, units", href: "/calc", icon: "calculator", group: "Reference", hue: "slate" },
  { id: "training", title: "Training", sub: "Scenarios and lesson review", href: "/training", icon: "school", group: "Training", hue: "green" },
  { id: "quals", title: "Qualifications", sub: "Certifications and reminders", href: "/quals", icon: "ribbon", group: "Training", hue: "amber" },
  { id: "notebook", title: "Shift Notebook", sub: "Notes, court dates, follow-ups", href: "/notebook", icon: "journal", group: "Admin", hue: "violet" },
  { id: "activity", title: "My Activity", sub: "Monthly and yearly counts", href: "/activity", icon: "stats-chart", group: "Admin", hue: "blue" },
  { id: "department", title: "Department", sub: "Join your agency", href: "/department", icon: "people", group: "Admin", hue: "cyan" },
  { id: "settings", title: "Settings", sub: "Agency pack, server, privacy", href: "/settings", icon: "settings", group: "Admin", hue: "slate" },
];

const EXTRA_SCREENS: Tool[] = [
  { id: "help", title: "Help Center", sub: "Guides and support", href: "/help", icon: "help-buoy", group: "Admin", hue: "slate" },
  { id: "plan", title: "Plan & Usage", sub: "Subscription and AI quota", href: "/plan", icon: "card", group: "Admin", hue: "slate" },
  { id: "updates", title: "Updates", sub: "Law and policy alerts", href: "/updates", icon: "notifications", group: "Admin", hue: "amber" },
  { id: "privacy", title: "Privacy", sub: "Data handling", href: "/privacy", icon: "lock-closed", group: "Admin", hue: "slate" },
  { id: "terms", title: "Terms & Disclaimers", sub: "Legal notices", href: "/terms", icon: "document-text", group: "Admin", hue: "slate" },
];

export const toolById = (id: string) => TOOLS.find((t) => t.id === id) ?? EXTRA_SCREENS.find((t) => t.id === id);
