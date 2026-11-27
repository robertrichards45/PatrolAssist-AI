# Getting PatrolAssist AI on your iPhone (Windows PC, no Mac needed)

There are two ways. Start with **A** today; switch to **B** when you want a real installed app.

## A. Test it now with Expo Go (free, about 10 minutes)

The app runs inside Apple's free **Expo Go** app while your PC is on.

1. iPhone: install **Expo Go** from the App Store.
2. PC: install Node.js LTS from nodejs.org if `node -v` doesn't work in a terminal.
3. PC: double-click **`START_ON_IPHONE.cmd`** in this folder. The first run takes a few minutes while it downloads packages.
4. A QR code appears in the window. On the iPhone, open the **Camera**, point it at the QR code and tap the banner. The app opens in Expo Go.
5. Your iPhone and PC must be on the same Wi-Fi. If the phone can't connect, close the window and run **`START_ON_IPHONE_TUNNEL.cmd`** instead. It works from any network.

Changes to the code show up on the phone instantly while the window stays open.

## B. Real installed app: TestFlight, then the App Store

This builds a real iPhone app on Expo's cloud Macs, so you don't need a Mac.

**One-time costs and accounts (yours to approve):**
- **Apple Developer Program:** $99/year at developer.apple.com/programs. This is required by Apple for any installed or App Store app.
- **Expo account:** free at expo.dev. The free plan includes a limited number of cloud builds per month.

**Steps (run in a terminal inside the `mobile` folder):**
```sh
npm install -g eas-cli
eas login                         # your Expo account
eas init                          # links the project (one time)
npm run build:ios:testflight      # builds in the cloud and uploads to TestFlight
```
EAS asks you to sign in to your Apple Developer account and creates the certificates for you. Answer **Yes** to its prompts. About 20–40 minutes later the build appears in **TestFlight**. Install the TestFlight app on your iPhone and tap **Install**.

Before submitting to the App Store you'll also need a privacy policy URL, screenshots and the review notes. Those are covered in Phase 8 of the spec. Apple reviews law-enforcement apps carefully, so the app must be clearly a reference and productivity tool. It already avoids official branding and shows "not legal advice" notices.

## App details already set

| Setting | Value |
|---|---|
| App name | PatrolAssist AI |
| Bundle ID | `ai.patrolassist.app` (change this in `mobile/app.json` if you own a different domain) |
| Version / build | 0.1.0 / 1 |
| Icon and splash | Navy shield, "PA" |
| iPad | Supported |
| Encryption export flag | Standard (no custom encryption) |
