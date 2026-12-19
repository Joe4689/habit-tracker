"""Generate Thinker's alarm sounds (WAV) and icons (PNG/ICO)."""
import math, struct, sys, wave
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(sys.argv[1])
RATE = 22050

def write_wav(path, samples):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s)) * 32767 * 0.8)) for s in samples))

def tone(freq, dur, decay=3.0, harmonics=((1, 1.0), (2, 0.25), (3, 0.08)), attack=0.01):
    n = int(RATE * dur)
    out = []
    for i in range(n):
        t = i / RATE
        env = min(1, t / attack) * math.exp(-decay * t)
        out.append(env * sum(a * math.sin(2 * math.pi * freq * h * t) for h, a in harmonics))
    return out

def mix(total_sec, parts):
    buf = [0.0] * int(RATE * total_sec)
    for start, samples in parts:
        o = int(RATE * start)
        for i, s in enumerate(samples):
            if o + i < len(buf):
                buf[o + i] += s
    peak = max(abs(x) for x in buf) or 1
    return [x / peak for x in buf]

sounds = root / "src/renderer/public/sounds"
sounds.mkdir(parents=True, exist_ok=True)
# Soft rising chime: C5 E5 G5 C6, then a pause so the loop breathes.
notes = [523.25, 659.25, 783.99, 1046.5]
write_wav(sounds / "chime.wav", mix(3.6, [(i * 0.35, tone(f, 2.2, decay=2.2)) for i, f in enumerate(notes)]))
# Gentle bell: one warm strike with inharmonic partials.
write_wav(sounds / "bell.wav", mix(3.0, [(0, tone(440, 2.8, decay=1.6, harmonics=((1, 1), (2.76, 0.3), (5.4, 0.1))))]))
# Calm pulse: two soft low tones.
write_wav(sounds / "pulse.wav", mix(2.4, [(0, tone(392, 0.9, decay=4, attack=0.08)), (0.5, tone(392, 0.9, decay=4, attack=0.08))]))

icons = root / "assets/icons"
icons.mkdir(parents=True, exist_ok=True)

def draw_icon(size, bg=True):
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if bg:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=(15, 23, 42, 255))
    accent = (129, 140, 248, 255)
    # Thought bubble: one big circle and two small trailing ones.
    cx, cy, r = s * 0.56, s * 0.42, s * 0.26
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=accent)
    for (x, y, rr) in ((0.30, 0.72, 0.075), (0.19, 0.85, 0.045)):
        d.ellipse([s * x - s * rr, s * y - s * rr, s * x + s * rr, s * y + s * rr], fill=accent)
    # A check mark inside the bubble.
    w = max(2, int(s * 0.045))
    d.line([(cx - r * 0.45, cy + r * 0.02), (cx - r * 0.1, cy + r * 0.35), (cx + r * 0.5, cy - r * 0.3)],
           fill=(15, 23, 42, 255), width=w, joint="curve")
    return img.resize((size, size), Image.LANCZOS)

big = draw_icon(256)
big.save(icons / "icon.png")
big.save(icons / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
draw_icon(32).save(icons / "tray.png")
draw_icon(64).save(icons / "tray@2x.png")
print("ok")
