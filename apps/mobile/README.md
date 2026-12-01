# Al-Maher mobile app

The app uses Flutter with Riverpod, Arabic/English localization, local prayer-time
calculation, and a feature-oriented layout.

## Run

From this directory, run `flutter pub get`, then:

- Android emulator: `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000`
- Physical device: replace `10.0.2.2` with the development machine's LAN address.

The API and MinIO must be reachable from the device. Configure the API's
`S3_PUBLIC_ENDPOINT` to a MinIO URL reachable by both the app and browser when
using audio/video uploads.

## Validate

Run `flutter gen-l10n`, `flutter analyze`, and `flutter test`. Android builds
require an Android SDK; iOS builds require macOS and Xcode.
