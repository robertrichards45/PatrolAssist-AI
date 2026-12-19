# Putting PatrolAssist AI on TestFlight (no Mac needed)

GitHub's Mac machines build the app, sign it with your Apple Developer account, and upload it. You do the four setup steps once, from any browser on your PC.

## One-time setup

1. **Create the app record.** Go to [App Store Connect](https://appstoreconnect.apple.com) > Apps > **+** > New App.
   - Platform: iOS. Name: **PatrolAssist AI**. Primary language: English (U.S.).
   - Bundle ID: **ai.patrolassist.app**. If it isn't in the list, register it first at developer.apple.com > Certificates, Identifiers & Profiles > Identifiers > **+** > App IDs > App, with Explicit Bundle ID `ai.patrolassist.app`.
   - SKU: anything, e.g. `patrolassist-ai`.
2. **Create an API key.** App Store Connect > Users and Access > Integrations > App Store Connect API > Team Keys > **+**. Name it `GitHub TestFlight` and give it **Admin** access (Xcode needs it to create the signing certificate). Download the `.p8` file. Apple lets you download it **once**.
3. **Find your Team ID** at developer.apple.com > Account > Membership details (10 characters).
4. **Add four secrets to GitHub.** github.com/robertrichards45/PatrolAssist-AI > Settings > Secrets and variables > Actions > **New repository secret**:

   | Name | Value |
   |---|---|
   | `ASC_KEY_ID` | The key's ID from step 2 (e.g. `ABC123DEFG`) |
   | `ASC_ISSUER_ID` | The Issuer ID shown above the keys list |
   | `ASC_KEY_P8` | Open the `.p8` file in Notepad and paste **all** of it, including the BEGIN and END lines |
   | `APPLE_TEAM_ID` | Your Team ID from step 3 |

   Keep the `.p8` file somewhere safe and don't share it. Anyone with it can manage your apps.

## Each upload

1. GitHub > **Actions** > **TestFlight** > **Run workflow** > pick the branch > Run.
2. It takes about 30–45 minutes. When it turns green, Apple takes another 10–30 minutes to process the build.
3. App Store Connect > your app > **TestFlight**. The build appears there. Answer the export-compliance question if asked (the app declares it uses no non-exempt encryption).
4. **Internal testing** (you and up to 100 people on your App Store Connect team): add yourself under Internal Testing and install the **TestFlight** app on your iPhone. No Apple review is needed.
5. **External testing** (other departments, up to 10,000 testers by email or public link): create an external group and submit the build for Beta App Review. Apple usually responds within a day.

Each run gets a new build number automatically (1000 + the run number), so TestFlight never rejects an upload as a duplicate.

## If a run fails

- "Secret … is missing": recheck step 4. Names must match exactly.
- "No profiles for 'ai.patrolassist.app'" or "Cloud signing permission error": the API key needs **Admin** access, and the bundle ID must be registered (step 1).
- "job was not acquired": GitHub's Mac machines were busy. Run it again.
