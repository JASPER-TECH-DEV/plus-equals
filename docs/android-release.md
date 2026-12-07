# Android release builds

Release APKs are signed with a key only the maintainer holds. Android only
installs an update signed with the same key as the installed app, so a
copy signed by anyone else can't replace it.

## One-time setup

Create a key outside the repo and keep a backup of the file and its
password somewhere safe (a password manager). If the key is lost, installed
apps can't be updated; people would have to uninstall and lose their spaces.

```sh
keytool -genkeypair -v -storetype PKCS12 -keystore ~/.android-keys/calculator-release.jks \
  -alias calculator -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Calculator"
```

Then tell Gradle where it is, in `~/.gradle/gradle.properties` (never in the repo):

```properties
CALC_UPLOAD_STORE_FILE=C:/Users/you/.android-keys/calculator-release.jks
CALC_UPLOAD_STORE_PASSWORD=...
CALC_UPLOAD_KEY_ALIAS=calculator
CALC_UPLOAD_KEY_PASSWORD=...
```

`plugins/withReleaseSigning.js` wires these into the generated Android
project. Without them, a release build comes out unsigned.

## Building

```sh
npx expo prebuild -p android --no-install
cd android && ./gradlew assembleRelease
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. Check
it is signed with your key, not the debug one:

```sh
apksigner verify --print-certs app-release.apk
```

On Windows, build from a short path such as `C:\pe` to stay under the
260-character path limit.
