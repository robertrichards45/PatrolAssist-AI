# PatrolAssist AI — Commercial & Subscription Pricing Proposal

> **Status:** Technical infrastructure ready (server webhook, entitlement verification, restore endpoint, client `billing.ts`).
> **Pricing Activation:** Requires explicit owner approval before creating paid App Store Connect products or setting `EXPO_PUBLIC_REVENUECAT_IOS_KEY`.

## Recommended Tier Structure

| Tier | Proposed Price | Daily AI Limit | Included Features |
|---|---|---|---|
| **Free** | `$0` | `5/day` (currently `40/day` in beta) | Offline state & federal law lookup (14 states + US-FED + UCMJ), report writer from officer facts, inspector, training basics, statements, diagrams, scanner, forms, notebook, calculators |
| **Officer Pro** | `$9.99/mo` or `$79.99/yr` | `100/day` | Everything in Free + AI conversational assistant, AI report narrative polish, CourtListener case law search, elements checklist & offense comparison, law-change briefings |
| **Professional** | `$14.99/mo` or `$119.99/yr` | `300/day` | Everything in Officer Pro + expanded AI quota, priority multi-state research, and advanced training drills |
| **Department Edition** | Custom (`~$8/officer/mo` suggested) | `1,000/day` | Everything in Professional + versioned department policy library, custom agency wording packs, required report items, and admin oversight |

## Unit Economics (`gpt-6.2-sol`)
- Model cost: ~`$2 / 1M` input tokens, ~`$10 / 1M` output tokens (average conversational turn ~$0.005–$0.015).
- At `100 requests/day` typical officer usage (~15–25 requests/day on shift), monthly AI COGS is ~$1.50–$3.50/user, leaving healthy margin after Apple's 15–30% fee.
- Hard server-side safety cap: `PATROLASSIST_AI_DAILY_BUDGET_USD` (default `$10/day`) pauses AI cleanly without breaking offline tools.

## App Store Connect & RevenueCat Activation Checklist (Owner-Only)
1. Create auto-renewable subscription group `PatrolAssist Subscriptions` in App Store Connect (`6848663819`).
2. Create products: `ai.patrolassist.officer_pro.monthly`, `ai.patrolassist.officer_pro.annual`, `ai.patrolassist.professional.monthly`, `ai.patrolassist.professional.annual`.
3. Configure RevenueCat entitlements `officer_pro` and `professional` pointing to `https://api-production-1d4f4369.up.railway.app/v1/billing/revenuecat` with `PATROLASSIST_REVENUECAT_WEBHOOK_SECRET`.
4. Install `react-native-purchases` in `mobile/` and set `EXPO_PUBLIC_REVENUECAT_IOS_KEY` in EAS / GitHub Actions secrets.
5. Lower `TIERS["free"]` in `backend/app/models.py` from `40` to `5` before public commercial launch.
