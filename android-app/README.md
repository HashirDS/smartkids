# AI Tutor for Android

A Capacitor wrapper around the AI Tutor website. Developed by XactGen AI. App id `ai.xactgen.aitutor`.

**Mode:** the built website is bundled inside the APK and calls the live API
(`https://smartkids-beta.vercel.app`). The page's origin is `http://localhost` (`androidScheme: http`),
which the backend already allows, so no `CORS_ORIGINS` change is needed. Rebuild after website changes.

## Build (Windows)

Needs JDK 21, the Android SDK (platform 37) and `android/local.properties` with
`sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk` (forward slashes).

    npm install            # in android-app/ (the website's dependencies must be installed in the repo root)
    npm run apk            # builds the website, syncs it, and builds the debug APK

The APK is `android/app/build/outputs/apk/debug/app-debug.apk`. Minimum Android 8.0 (API 26).
Gradle 9.5.0 and the Android Gradle plugin 9.3.1 are pinned.

## Known limits in the app

- The browser's built-in speech voice is not available, and voice commands / spoken quiz answers that
  use browser speech recognition may not work. The "say it" recorder and typing work.
- File downloads (a parent's "Download data") and printing a login card do not work.
- "Copy link for parents" on the school page copies a `http://localhost/...` link. Use the website for that.
- A textbook QR code scanned with the phone's camera opens the website in the browser, not the app.

## Play Store (not started)

Would need a Google Play developer account, a signed release bundle with a key kept safe, a privacy
policy link and data safety form, and the Families (children's app) review.
