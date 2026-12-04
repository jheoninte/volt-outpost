# iOS service configuration

`GoogleService-Info.plist` is downloaded from the Firebase console for project
`volt-outpost`, iOS app `com.interest.voltoutpost`. The local copy is ignored by
Git; download the same file on the Mac from Project settings → General →
VOLT OUTPOST iOS, or use the local iOS handoff archive prepared for this task.

Firebase Analytics is wired in code (src/analytics/analytics.ts) but collection
is off by default (Info.plist FIREBASE_ANALYTICS_COLLECTION_ENABLED=false) and is
enabled only after the consent flow. Place the file at ios/config/GoogleService-Info.plist (Git-ignored). The App
target's "Copy Firebase Config" build phase copies it into the app when present;
without it the plugin logs a warning and sends nothing. AdMob and StoreKit purchase UI are now connected via
Capacitor plugins; see `docs/native-monetization.md` for test-unit defaults and
pending Mac/iPhone validation. Adding this Firebase file alone does not
initialize Firebase or send analytics events.
Never place service-account JSON, APNs keys or signing credentials here.
