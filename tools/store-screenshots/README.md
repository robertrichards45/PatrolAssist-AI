# Store screenshots

Generated from the real app (web build) with Playwright, then captioned.

1. `cd mobile && npm i --no-save react-native-web react-dom && npx expo export --platform web --output-dir /tmp/webout`
2. Serve `/tmp/webout` as a single-page app on port 8765.
3. `python3 cap.py phone 390 844 3` and `python3 cap.py tablet 1032 1376 2` (raw screens to /tmp/store/raw)
4. `python3 compose.py` (captioned images to /tmp/store/out)

Sizes: iPhone 6.9" 1290×2796, iPhone 6.5" 1242×2688, iPad 13" 2064×2752, Android phone 1080×2160, Android 10" tablet 1600×2560.
Sample people and places in the report screenshot are fictional.
