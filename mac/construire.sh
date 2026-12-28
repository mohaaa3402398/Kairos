#!/bin/bash
# Fabrique « dist/Kairos.app » et son image disque, sans rien télécharger.
set -euo pipefail
cd "$(dirname "$0")/.."
PY=/Library/Developer/CommandLineTools/Library/Frameworks/Python3.framework/Versions/3.9
VERSION=$(sed -n 's/^APP_VERSION = "\(.*\)"/\1/p' config.py)
OUT="dist/Kairos.app"
DMG="dist/Kairos $VERSION.dmg"
FW="$OUT/Contents/Frameworks/Python3.framework"
CODE="$OUT/Contents/Resources/app"

rm -rf "dist/Kairos.app" dist/image
mkdir -p "$OUT/Contents/MacOS" "$CODE" "$FW/Versions/3.9/lib" "$FW/Versions/3.9/Resources"

# 1. Python et ses modules
cp "$PY/Python3" "$FW/Versions/3.9/"
cp "$PY/Resources/Info.plist" "$FW/Versions/3.9/Resources/"
rsync -a --exclude __pycache__ --exclude ensurepip --exclude lib2to3 --exclude tkinter --exclude 'config-3.9*' --exclude site-packages \
    "$PY/lib/python3.9" "$FW/Versions/3.9/lib/"
rsync -a --exclude __pycache__ --exclude RECORD --exclude direct_url.json --exclude 'pip*' --exclude 'setuptools*' --exclude pkg_resources --exclude _distutils_hack --exclude '*.pth' \
    .venv/lib/python3.9/site-packages "$FW/Versions/3.9/lib/python3.9/"
ln -s 3.9 "$FW/Versions/Current"
ln -s Versions/Current/Python3 "$FW/Python3"
ln -s Versions/Current/Resources "$FW/Resources"

# 2. Code de l'app
cp app.py access_control.py archives.py conges.py config.py database.py estimation.py elan.py fenetre.py maj.py planning.py ressenti.py voix.py "$CODE/"
rsync -a --exclude .DS_Store --exclude app.icns --exclude logo.jpg --exclude icon.iconset static templates "$CODE/"
.venv/bin/python -m compileall -q --invalidation-mode unchecked-hash "$CODE" "$FW/Versions/3.9/lib/python3.9" || true

# 3. Lanceur, icône et fiche d'identité
mkdir -p dist/include && ln -sfn "$PY/Headers" dist/include/Python
clang -O2 -arch arm64 -mmacosx-version-min=12.0 -Idist/include -I"$PY/Headers" mac/lanceur.c "$PY/Python3" \
    -Wl,-rpath,@executable_path/../Frameworks -o "$OUT/Contents/MacOS/Kairos"
rm -rf dist/icone && mkdir -p dist/icone/app.iconset
.venv/bin/python mac/icone.py dist/icone/app.iconset
cp dist/icone/logo.png dist/icone/apple-touch-icon.png "$CODE/static/img/"
cp dist/icone/logo.png dist/icone/apple-touch-icon.png static/img/
iconutil -c icns dist/icone/app.iconset -o "$OUT/Contents/Resources/app.icns"
cat > "$OUT/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Kairos</string>
<key>CFBundleIdentifier</key><string>com.deeplearning.app</string>
<key>CFBundleName</key><string>Kairos</string>
<key>CFBundleDisplayName</key><string>Kairos</string>
<key>CFBundleIconFile</key><string>app</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$VERSION</string>
<key>CFBundleVersion</key><string>$VERSION</string>
<key>CFBundleDevelopmentRegion</key><string>fr</string>
<key>CFBundleLocalizations</key><array><string>fr</string></array>
<key>LSApplicationCategoryType</key><string>public.app-category.education</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSLocalNetworkUsageDescription</key><string>Pour ouvrir tes révisions sur ton iPhone et ton iPad.</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/><key>NSAllowsArbitraryLoadsInWebContent</key><true/></dict>
</dict></plist>
P

# 4. Signature locale, de l'intérieur vers l'extérieur
find "$FW" \( -name '*.so' -o -name '*.dylib' \) -type f -exec codesign --force -s - {} +
codesign --force -s - "$FW/Versions/3.9"
codesign --force -s - "$OUT"
codesign --verify --deep --strict "$OUT"

# 5. Image disque : l'app à glisser dans Applications
mkdir -p dist/image
ditto "$OUT" "dist/image/Kairos.app"
ln -s /Applications dist/image/Applications
hdiutil create -quiet -ov -volname "Kairos" -srcfolder dist/image -format UDZO "$DMG"
rm -f dist/Kairos-*.zip
ditto -c -k --keepParent "$OUT" "dist/Kairos-$VERSION.zip"  # fichier lu par les mises à jour
rm -rf dist/image dist/include dist/icone
echo "OK $VERSION"; du -sh "$OUT" "$DMG"
