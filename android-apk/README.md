# Veloz SOS Android test APK

This isolated Android Studio project embeds the existing hosted Veloz SOS web application at https://veloz-sos-multi-tenant-core.rork.app/. It does not contain a second backend or modify the web project. It uses a unique test package, com.velozos.sos.test, and standard debug signing for direct installation. No Play Store submission.

It requires network service. Foreground location and file selection are supported by the wrapper, subject to operating-system consent. Login, SOS submission, authorization, dispatch, and handling of data remain the hosted application's responsibility. External links launch an external app/browser; embedded third-party OAuth, camera capture, background location, push, and offline emergency operation are not implemented by this test wrapper.

Test with authorized test accounts and test incidents only. Verify login, tenant isolation, GPS permission (including denial), file selection, and full SOS workflow with the backend before considering a production mobile app. Do not rely on this APK for emergency assistance.

Build with JDK 17, Android SDK 35, and Gradle 8.11.1:
`gradle -p android-apk :app:assembleDebug`
