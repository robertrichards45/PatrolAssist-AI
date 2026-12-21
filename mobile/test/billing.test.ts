import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isBillingConfigured, planById, SUBSCRIPTION_PLANS } from "../src/core/billingPlans";

describe("subscription plans & billing readiness", () => {
  it("exposes all four tiers with expected daily AI limits", () => {
    assert.deepEqual(
      SUBSCRIPTION_PLANS.map((p) => p.id),
      ["free", "officer_pro", "professional", "department"],
    );
    assert.equal(planById("officer_pro").productId, "ai.patrolassist.officer_pro.monthly");
    assert.equal(planById("professional").dailyAiLimit, 300);
    assert.equal(planById("unknown").id, "free");
  });

  it("stays in beta-preview mode unless EXPO_PUBLIC_REVENUECAT_IOS_KEY is set", () => {
    assert.equal(isBillingConfigured({}), false);
    assert.equal(isBillingConfigured({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: "   " }), false);
    assert.equal(isBillingConfigured({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: "appl_test_key" }), true);
  });
});
