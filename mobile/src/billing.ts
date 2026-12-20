/**
 * Subscription & StoreKit/RevenueCat readiness layer.
 * Subscriptions stay in beta-preview mode until the owner sets EXPO_PUBLIC_REVENUECAT_IOS_KEY
 * and activates the App Store Connect products. Entitlements are always verified server-side.
 */
import { api } from "./api";

export type PlanSpec = {
  id: "free" | "officer_pro" | "professional" | "department";
  name: string;
  productId?: string;
  proposedPrice: string;
  aiLimit: string;
  features: string;
};

export const SUBSCRIPTION_PLANS: PlanSpec[] = [
  {
    id: "free",
    name: "Free",
    proposedPrice: "$0",
    aiLimit: "5–40 AI requests/day (beta: 40)",
    features: "Offline state & federal law lookup, report writer from your facts, review, training basics, statements, diagrams, scanner.",
  },
  {
    id: "officer_pro",
    name: "Officer Pro",
    productId: "ai.patrolassist.officer_pro.monthly",
    proposedPrice: "Proposed $9.99/mo",
    aiLimit: "100 AI requests/day",
    features: "AI conversational assistant, AI report polish, case law search, elements checklist & offense comparison, law-change briefings.",
  },
  {
    id: "professional",
    name: "Professional",
    productId: "ai.patrolassist.professional.monthly",
    proposedPrice: "Proposed $14.99/mo",
    aiLimit: "300 AI requests/day",
    features: "Everything in Officer Pro plus expanded AI quota, priority case law & multi-state research, and advanced training drills.",
  },
  {
    id: "department",
    name: "Department Edition",
    proposedPrice: "Agency license",
    aiLimit: "1,000 AI requests/day",
    features: "Versioned department policy library, custom agency wording packs, required report items, and admin oversight.",
  },
];

export function isBillingConfigured(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY?.trim());
}

/** Sync and verify current entitlements with the PatrolAssist backend. */
export async function restoreEntitlements() {
  return api.restoreBilling();
}
