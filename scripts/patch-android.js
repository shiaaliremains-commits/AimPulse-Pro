const fs = require('fs');
const path = require('path');

const resDir = path.join(process.cwd(), 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(process.cwd(), 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const hasUserIcon = fs.existsSync(path.join(process.cwd(), 'resources', 'icon.jpg'));
const bgHex = hasUserIcon ? '#FFFFFF' : '#080A10';

const valuesDir = path.join(resDir, 'values');
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
fs.mkdirSync(valuesDir, { recursive: true });
fs.mkdirSync(anydpiDir, { recursive: true });

fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${bgHex}</color>\n</resources>\n`
);

const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background" />\n    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n</adaptive-icon>\n';
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptive);
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptive);

fs.writeFileSync(path.join(valuesDir, 'styles.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.NoActionBar">
        <item name="colorPrimary">#00D9FF</item>
        <item name="colorPrimaryDark">#080A10</item>
        <item name="colorAccent">#8B5CF6</item>
        <item name="android:windowBackground">#080A10</item>
        <item name="android:statusBarColor">#080A10</item>
        <item name="android:navigationBarColor">#080A10</item>
    </style>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowBackground">#080A10</item>
        <item name="android:statusBarColor">#080A10</item>
        <item name="android:navigationBarColor">#080A10</item>
    </style>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">#080A10</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>\n`);

if (fs.existsSync(manifestPath)) {
  let m = fs.readFileSync(manifestPath, 'utf8');
  if (!m.includes('android:hardwareAccelerated="true"')) m = m.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  if (!m.includes('android:screenOrientation=')) m = m.replace('<activity', '<activity\n            android:screenOrientation="fullUser"');
  fs.writeFileSync(manifestPath, m);
}
