# NearCraft Deployment & Packaging Instructions

## 1. Environment Configuration
Copy `.env.example` to `.env` and configure production secrets:
- `SESSION_SECRET`: 32+ byte random string for HMAC session signing.
- `ADMIN_BOOTSTRAP_PASSCODE`: Strong administrator passcode for the Admin Governance Console.
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`: Optional Razorpay credentials for live UPI/Card/NetBanking orders (omit to run in built-in signed Sandbox Gateway mode).
- `SQLITE_DB_PATH`: Persistent disk mount path (e.g. `/var/data/nearcraft.db`).

## 2. Web & Backend Hosting (Node.js / Cloud Run / VPS)
```bash
npm install
npm run build
NODE_ENV=production PORT=3000 npm start
```
- Mount persistent storage volumes for `./data` (SQLite database), `./backups` (snapshots), and `./uploads` (business/product images).
- Ensure WebSocket upgrade (`Upgrade: websocket`, `Connection: Upgrade`) is enabled on your reverse proxy (Nginx / Cloud Run / Load Balancer) for `/ws`.

## 3. Android Deployment (APK / Google Play TWA or Capacitor)
This container does not include the Android SDK (`gradle` / `adb`), so APK compilation runs on your build machine or CI runner:
```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init NearCraft in.nearcraft.app --web-dir=dist
npx cap add android
npx cap sync android
cd android && ./gradlew assembleRelease
```
Configure `server.url` in `capacitor.config.ts` to point to your deployed HTTPS backend URL for live API & WebSocket access, and declare `ACCESS_FINE_LOCATION` in `AndroidManifest.xml`.

## 4. iOS Deployment (App Store / Capacitor)
On macOS with Xcode installed:
```bash
npm run build
npm install @capacitor/ios
npx cap add ios
npx cap sync ios
npx cap open ios
```
Add `NSLocationWhenInUseUsageDescription` in `Info.plist` for GPS storefront discovery, then Archive & distribute via Xcode / TestFlight.
