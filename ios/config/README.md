# iOS service configuration

`GoogleService-Info.plist` is downloaded from the Firebase console for project
`volt-outpost`, iOS app `com.interest.voltoutpost`. The local copy is ignored by
Git; download the same file on the Mac from Project settings → General →
VOLT OUTPOST iOS, or use the local iOS handoff archive prepared for this task.

This folder is staging for the Mac integration. The current Xcode target does
not yet link Firebase Analytics, Google Mobile Ads or a StoreKit purchase UI.
Adding this file alone does not initialize Firebase or send analytics events.
Never place service-account JSON, APNs keys or signing credentials here.
