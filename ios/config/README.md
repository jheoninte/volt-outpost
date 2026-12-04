# iOS service configuration

`GoogleService-Info.plist` is downloaded from the Firebase console for project
`volt-outpost`, iOS app `com.interest.voltoutpost`. The local copy is ignored by
Git; download the same file on the Mac from Project settings → General →
VOLT OUTPOST iOS, or use the local iOS handoff archive prepared for this task.

Firebase remains unlinked. AdMob and StoreKit purchase UI are now connected via
Capacitor plugins; see `docs/native-monetization.md` for test-unit defaults and
pending Mac/iPhone validation. Adding this Firebase file alone does not
initialize Firebase or send analytics events.
Never place service-account JSON, APNs keys or signing credentials here.
