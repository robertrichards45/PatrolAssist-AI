/**
 * Subscription & StoreKit/RevenueCat readiness layer.
 * Subscriptions stay in beta-preview mode until the owner sets EXPO_PUBLIC_REVENUECAT_IOS_KEY
 * and activates the App Store Connect products. Entitlements are always verified server-side.
 */
import { api } from "./api";
import { isBillingConfigured, planById, SUBSCRIPTION_PLANS, type PlanId, type PlanSpec } from "./core/billingPlans";

export { isBillingConfigured, planById, SUBSCRIPTION_PLANS, type PlanId, type PlanSpec };

/** Sync and verify current entitlements with the PatrolAssist backend. */
export async function restoreEntitlements() {
  return api.restoreBilling();
}
