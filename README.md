# Backyard Slog

A quick-fire cricket batting game for phones, inspired by Stick Cricket. The opposition bats first and sets a
target; you chase it, tapping **Leg** or **Off** just before the ball reaches you.

**Play:** https://jkcnnn.github.io/backyard-slog/

To install on Android: open the link in Chrome, then Menu ⋮ → **Add to Home screen**. It opens full-screen in
landscape and works offline.

Personal project. All teams and players are invented.

## Development

```
python3 -m http.server 8080    # then open http://localhost:8080
npm test                       # engine tests
python3 tests/smoke.py         # plays a full match in a headless browser
```

See `CLAUDE.md` for the code layout and how features are worked through.
