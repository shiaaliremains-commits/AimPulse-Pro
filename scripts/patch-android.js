const fs = require('fs');
const path = require('path');

const resDir = path.join(process.cwd(), 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(process.cwd(), 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(resDir)) {
  console.error('Android res directory not found');
  process.exit(1);
}

const valuesDir = path.join(resDir, 'values');
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
fs.mkdirSync(valuesDir, { recursive: true });
fs.mkdirSync(anydpiDir, { recursive: true });

fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#070B16</color>\n</resources>\n'
);

const adaptiveIconXml = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">',
  '    <background android:drawable="@color/ic_launcher_background" />',
  '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />',
  '</adaptive-icon>',
  ''
].join('\n');

fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveIconXml);
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveIconXml);

const stylesXml = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<resources>',
  '    <style name="AppTheme" parent="Theme.AppCompat.NoActionBar">',
  '        <item name="colorPrimary">#00E5FF</item>',
  '        <item name="colorPrimaryDark">#070B16</item>',
  '        <item name="colorAccent">#8B5CF6</item>',
  '        <item name="android:windowBackground">@color/ic_launcher_background</item>',
  '        <item name="android:statusBarColor">#070B16</item>',
  '        <item name="android:navigationBarColor">#070B16</item>',
  '    </style>',
  '    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.NoActionBar">',
  '        <item name="windowActionBar">false</item>',
  '        <item name="windowNoTitle">true</item>',
  '        <item name="android:windowBackground">@color/ic_launcher_background</item>',
  '        <item name="android:statusBarColor">#070B16</item>',
  '        <item name="android:navigationBarColor">#070B16</item>',
  '    </style>',
  '    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">',
  '        <item name="android:background">@color/ic_launcher_background</item>',
  '        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>',
  '    </style>',
  '</resources>',
  ''
].join('\n');

fs.writeFileSync(path.join(valuesDir, 'styles.xml'), stylesXml);

if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android:hardwareAccelerated="true"')) {
    manifest = manifest.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  }
  if (!manifest.includes('android:screenOrientation=')) {
    manifest = manifest.replace('<activity', '<activity\n            android:screenOrientation="fullUser"');
  }
  fs.writeFileSync(manifestPath, manifest);
}

console.log('Android XML & Manifest patched successfully.');
