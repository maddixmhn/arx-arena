set -eu
cd packaging
echo '{"name":"arena","private":true}' > package.json
npm install --no-audit --no-fund @capacitor/core@7 @capacitor/android@7 @capacitor/cli@7
echo '{"appId":"ir.arx.arena","appName":"ARX Arena","webDir":"dist"}' > capacitor.config.json
npx cap add android
cp mobile/*.java android/app/src/main/java/ir/arx/arena/
cd android
sed -i '/<application/i\    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />' app/src/main/AndroidManifest.xml
cat > app/src/main/res/xml/file_paths.xml <<'XML'
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="updates" path="updates/" />
</paths>
XML
sed -i "s/versionCode 1$/versionCode $1/; s/versionName \"1.0\"/versionName \"${GITHUB_REF_NAME#v}\"/" app/build.gradle
grep -F "versionCode $1" app/build.gradle
grep -F "versionName \"${GITHUB_REF_NAME#v}\"" app/build.gradle
for dir in app/src/main/res/mipmap-*dpi; do
  cp ../dist/icon.png "$dir/ic_launcher.png"
  cp ../dist/icon.png "$dir/ic_launcher_round.png"
  cp ../dist/icon.png "$dir/ic_launcher_foreground.png"
done
bash gradlew assembleRelease
