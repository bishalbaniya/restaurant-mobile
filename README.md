# Baresto Android

Use Bun 1.3.14, JDK 17 and the Android SDK. Copy .env.example to .env. EXPO_PUBLIC_API_ORIGIN contains the API origin only. The Android emulator development default is http://10.0.2.2:3309. Use HTTPS for releases.

Run bun install --frozen-lockfile, bun run check, bun run test and bun run build. The build exports the JS bundle. For a debug APK use bun run apk:debug and run Metro with bun run dev. With installed Android Build Tools 37 use ORG_GRADLE_PROJECT_android.buildToolsVersion through Gradle properties or pass -Pandroid.buildToolsVersion=37.0.0 to Gradle.

For internal release builds set the public HTTPS origin and inject BARESTO_SIGNING_STORE (absolute keystore path), BARESTO_STORE_PASSWORD, BARESTO_KEY_ALIAS and BARESTO_KEY_PASSWORD from the secure build environment. Run bun run apk:release. Verify the release certificate with apksigner before distribution. Never ship the debug APK or commit a signing key.

The app uses a checked-in version of the API contract. Replace contracts/openapi-v2.json from an approved backend release, run bun run contracts and recheck the generated types. The app requires v2 REST and the authenticated /api/v2/events socket. Production distribution is blocked on role coverage, device testing and release verification.

The Manage tab requires API migrations through 0005. Owners can switch branches on this device, edit the business, configure weekly hours and change branch tax. Managers and administrators can edit dining areas, move and resize tables, assign waiters and configure local menu availability. Shared dish definitions and variants require an owner. A branch switch isolates drafts by branch. Return to the original branch to resume one.
