## Share the lyrics and Bible with the livestream

- New **Share** button (top right, and in Settings). It lets the livestream app on the vMix computer read the lyrics and
  the Bible verse from this laptop, and shows exactly what to type there:
  - **vMix**: livestream app 1.0.16 or newer, Setup > Graphics type (GT), box **Words laptop**: the address shown
    (for example `192.168.1.20:8198` for ANZGAC, `:8200` for MGSDAC), then **Test both**.
  - **OBS** (lyrics): the `?ld=...` shown, added to the hymn graphics' address.
  - Older livestream app (1.0.15): put the address in "LyricDisplay computer" (lyrics only).
- Share is **read only**: it answers only "what is the verse now" and nothing on this laptop can be changed through it.
  It stays off until you press Share, and **Stop sharing** turns it off.
- The first time, Windows may ask whether the app may use the network: choose **Private networks** and Allow.
  All computers must be on the same network.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
