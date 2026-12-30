"""The mark a bird leaves on a window: every feather is an arc with its own vane, shaft and barbs, laid in the order of a real wing."""
import numpy as np, numba as nb, math, sys
from PIL import Image

@nb.njit(cache=True)
def h1(i):
    x = math.sin(i * 127.1 + 311.7) * 43758.5453; return x - math.floor(x)

@nb.njit(cache=True)
def n1(x, k):
    i = math.floor(x); f = x - i; f = f * f * (3 - 2 * f); return h1(i + k * 57.0) * (1 - f) + h1(i + 1 + k * 57.0) * f

@nb.njit(cache=True)
def sm(a, b, x):
    t = (x - a) / (b - a); t = 0.0 if t < 0 else 1.0 if t > 1 else t; return t * t * (3 - 2 * t)

@nb.njit(cache=True)
def feather(img, bx, by, ang, L, wl, wt, kap, tone, seed, tip, notch, barb, shade, q=1.0):
    """bx,by base; ang direction; L length; wl, wt vane widths left and right of the shaft; kap curvature; tip roundness; notch: narrowing of the outer half"""
    H, W = img.shape; px = 1.0 / W; pad = 0.012
    R = L + max(wl, wt) + pad; x0 = max(0, int((bx - R) * W)); x1 = min(W, int((bx + R) * W) + 1); y0 = max(0, int((by - R) * W)); y1 = min(H, int((by + R) * W) + 1)
    ca, sa = math.cos(ang), math.sin(ang)
    for j in range(y0, y1):
        for i in range(x0, x1):
            dx, dy = (i + 0.5) * px - bx, (j + 0.5) * px - by
            u, v = dx * ca + dy * sa, -dx * sa + dy * ca            # along, across (v > 0: right of travel in screen space)
            if abs(kap) > 1e-6:                                     # bend the axis into an arc
                r = 1 / kap; rr = math.hypot(u, v - r); th = math.atan2(u, (r - v) * (1 if r > 0 else -1)); s = th * abs(r); t = (r - rr) if r > 0 else (rr + r)
            else: s, t = u, v
            s /= L
            if s < -0.05 or s > 1.06: continue
            left = t < 0; w = wl if left else wt; a = abs(t)
            prof = math.sqrt(max(0.0, 1 - max(0.0, (s - tip) / (1 - tip + 1e-9)) ** 2.2)) if s > tip else 1.0
            prof *= 0.32 + 0.68 * sm(-0.02, 0.26, s)
            if notch > 0: prof *= 1 - notch * sm(0.42, 0.62, s) * (1.0 if left else 0.62)
            e = w * prof
            # barbs that have come apart at the edge
            bs = s * L - a * 0.75; g = n1(bs * 210, seed + (3 if left else 9)); split = sm(0.80, 0.97, g) * (0.55 if left else 1.0) * sm(0.10, 0.3, s)
            e2 = e * (1 - 0.34 * split) + (n1(bs * 900, seed + 21) - 0.5) * 0.0010
            d = e2 - a; m = sm(-1.1 * px, 1.1 * px, d) * (1.0 if s > 0 else sm(-0.05, 0.0, s)) * (1.0 if s <= 1 else 0.0)
            if shade > 0 and d < 0 and s > 0.02 and s < 1.02:        # soft shade on what lies underneath
                k = math.exp(d / (0.0052 * shade)) * (0.62 if left else 0.40) * sm(0.02, 0.16, s); img[j, i] *= 1 - k
            if m <= 0: continue
            f = a / max(e2, 1e-6)
            y = 0.62 + 0.30 * f ** 1.6 * (1.0 if left else 0.55)     # light collects at the edge of the vane
            y *= 0.76 + 0.24 * math.sin(6.2831853 * (bs * barb + 0.20 * n1(bs * 120, seed + 40)))  # barbs
            y *= 0.80 + 0.40 * n1(bs * 64, seed + 5)                 # bands of thicker and thinner dust
            y *= 0.52 + 0.48 * sm(0.0, 0.5, s) + 0.22 * sm(0.72, 1.0, s)
            y *= 1 - 0.45 * split
            sw = q * (0.0013 + 0.0014 * (1 - s)); sh = math.exp(-(a / sw) ** 2); y = y * (1 - 0.60 * math.exp(-(a / (3.0 * sw)) ** 2)) + 1.20 * sh * (1 - 0.60 * max(0.0, s))
            img[j, i] = img[j, i] * (1 - m) + tone * min(y, 1.9) * m

def lerp(a, b, t): return a + (b - a) * t
def sm_(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def poly(P, t):
    P = np.array(P, float); d = np.hypot(*np.diff(P, axis=0).T); c = np.r_[0, np.cumsum(d)] / d.sum(); return np.array([np.interp(t, c, P[:, 0]), np.interp(t, c, P[:, 1])])

def wing(img, sh, side, lift=0.0, spread=1.0, scale=1.0, rot=0.0, rng=None, seed=0):
    """side: +1 right on screen, -1 left. Angles are measured up from the horizontal, y up; drawn dorsal side: inner feathers lie on top."""
    rng = rng or np.random.default_rng(seed); cr, sr = math.cos(rot), math.sin(rot)
    def P(x, y): X, Y = x * scale, y * scale; return sh[0] + side * (X * cr - Y * sr), sh[1] - (X * sr + Y * cr)
    def put(x, y, deg, L, wl, wt, kap, tone, tip=0.72, notch=0.0, barb=150, shade=1.0):
        a = math.radians(deg) + rot; ang = math.atan2(-math.sin(a), side * math.cos(a)); X, Y = P(x, y)
        lead = (wl, wt) if side > 0 else (wt, wl)                    # the narrow outer vane always faces forward
        feather(img, X, Y, ang, L * scale, lead[0] * scale, lead[1] * scale, side * kap / scale, tone, float(rng.integers(1, 4000)), tip, notch, barb / scale, shade)
    S, E, W, H = (0.0, 0.0), (0.085, 0.066 + lift * .5), (0.205, 0.128 + lift), (0.292, 0.150 + lift * 1.15)
    j = lambda s: float(rng.normal(0, s))
    # primaries, outermost first
    Lp = [0.232, 0.262, 0.272, 0.268, 0.254, 0.238, 0.222, 0.208, 0.196, 0.187]
    for i in range(10):
        t = i / 9; b = poly([H, W], t); deg = lerp(47, -47, t ** 0.92) * spread + j(0.8)
        put(b[0], b[1], deg, Lp[i] * (1 + j(0.012)), lerp(0.0085, 0.0135, t), lerp(0.0165, 0.0215, t), lerp(1.35, 0.75, t), lerp(1.10, 0.92, t), tip=lerp(0.80, 0.70, t), notch=lerp(0.42, 0.0, min(1, t * 1.7)), barb=150)
    # secondaries and tertials
    for i in range(12):
        t = (i + 0.6) / 12; b = poly([W, E], t); deg = lerp(-50, -84, t ** 0.9) * lerp(spread, 1, t) + j(0.9)
        put(b[0], b[1], deg, lerp(0.180, 0.150, t) * (1 + j(0.012)), 0.0140, 0.0215, lerp(0.7, 0.3, t), lerp(0.92, 0.82, t), tip=0.76)
    for i in range(5):
        t = (i + 0.5) / 5; b = poly([E, S], t); put(b[0], b[1] - 0.006, lerp(-84, -98, t) + j(1.0), lerp(0.145, 0.105, t), 0.0165, 0.021, 0.2, 0.80, tip=0.66)
    # coverts: three rows that shorten towards the front edge
    for i in range(9):
        t = i / 8.5; b = poly([H, W], t); put(b[0], b[1] + 0.002, lerp(41, -44, t ** 0.92) * spread + j(1), lerp(0.098, 0.092, t), 0.0095, 0.0145, 1.0, 1.02, tip=0.66, barb=185)
    for i in range(14):
        t = (i + 0.3) / 14; b = poly([W, E, S], t); put(b[0], b[1] + 0.003, lerp(-48, -88, t) + j(1.2), lerp(0.094, 0.078, t), 0.0125, 0.0165, 0.4, 0.98, tip=0.62, barb=185)
    for row, (n, L, off, tone) in enumerate([(19, 0.055, 0.006, 1.08), (24, 0.040, 0.010, 1.0), (28, 0.030, 0.013, 1.12), (30, 0.021, 0.015, 1.05)]):
        for i in range(n):
            t = (i + 0.5 * (row % 2)) / n; b = poly([(H[0] * 0.98, H[1]), W, E, (S[0] - 0.012, S[1] - 0.004)], t); k = sm(0.0, 0.45, t)
            put(b[0], b[1] + off * lerp(0.6, 1.0, k), lerp(20, -80, sm(0.0, 0.55, t)) + j(3), L * lerp(0.82, 1.0, k) * (1 + j(0.05)), L * 0.21, L * 0.24, 0.5, tone * (0.94 + 0.12 * rng.random()), tip=0.5, barb=60, shade=0.8)
    # alula, the bird's thumb
    for i in range(3): put(W[0] + 0.010 + i * 0.006, W[1] + 0.012 - i * 0.002, 30 - i * 9, 0.074 - i * 0.012, 0.006, 0.0095, 1.2, 1.12, tip=0.7, barb=190)

def bird(n=2048, lift=0.0, spread=1.0, tilt=0.0, seed=4, tail=1.0, centre=(0.5, 0.52), size=0.86, raise_=0.15):
    img = np.zeros((n, n)); rng = np.random.default_rng(seed); cx, cy = centre
    ct, st = math.cos(tilt), math.sin(tilt)
    def B(x, y): return cx + size * (x * ct + y * st), cy + size * (x * st - y * ct)       # y up in the bird's own frame, tilted
    def put(x, y, deg, L, wl, wt, kap, tone, tip, notch=0.0, barb=150, shade=1.0):
        a = math.radians(deg); ang = math.atan2(-math.sin(a), math.cos(a)) + tilt; X, Y = B(x, y); feather(img, X, Y, ang, L * size, wl * size, wt * size, kap / size, tone, float(rng.integers(1, 4000)), tip, notch, barb / size, shade)
    # tail: outer feathers below, middle pair on top
    order = [i for k in range(6) for i in (k, 11 - k)]
    for i in order:
        q = (i - 5.5) / 5.5; put(q * 0.020, -0.135, -90 + q * 37 * tail, 0.222 - 0.020 * abs(q) ** 2, 0.0215 if q < 0 else 0.0165, 0.0165 if q < 0 else 0.0215, 0.5 * q, 0.98 - 0.12 * (1 - abs(q)), 0.84)
    for i in range(7): q = (i - 3) / 3; put(q * 0.018, -0.105, -90 + q * 27 * tail, 0.105 - 0.02 * abs(q), 0.017, 0.017, 0.2 * q, 0.9, 0.55, barb=190)
    for s in (1, -1): wing(img, B(s * 0.040, 0.020), s, lift, spread, size, rot=raise_ - s * tilt + (0.05 if s > 0 else 0.0), rng=np.random.default_rng(seed + 11 * s + 20))
    # body and neck in one outline, tail to nape; a dim ground first, so that no gap shows between the feathers
    ys = [-0.165, -0.12, -0.06, 0.0, 0.045, 0.080, 0.105, 0.125, 0.140, 0.156]; ws = [0.022, 0.041, 0.053, 0.057, 0.052, 0.042, 0.032, 0.0255, 0.0225, 0.0225]
    from scipy.interpolate import PchipInterpolator
    W_ = PchipInterpolator(ys, ws); hx, hy = -0.012, 0.158
    axis = lambda y: hx * sm_(0.08, 0.158, y)
    yy, xx = np.mgrid[0:n, 0:n]; X = ((xx + 0.5) / n - cx) / size; Y = ((yy + 0.5) / n - cy) / size; u, v = X * ct + Y * st, X * st - Y * ct
    k = n * size / 1.3; body = (v > ys[0] + 0.02) & (v < 0.156); w = np.where(body, W_(np.clip(v, ys[0], ys[-1])), 0) - np.abs(u - axis(v)); m = np.clip((w - 0.004) * k + 0.5, 0, 1); img[:] = img * (1 - m) + 0.42 * m
    m = np.clip((1 - np.hypot((u - hx) / 0.0245, (v - hy) / 0.0222)) * 0.022 * k + 0.5, 0, 1); img[:] = img * (1 - m) + 0.55 * m
    rows = 32
    for r in range(rows):
        t = r / (rows - 1); y = lerp(-0.146, 0.150, t ** 0.94); hw = float(W_(y)) - 0.003; L = lerp(0.050, 0.0155, sm(0.05, 0.95, t)); m = max(3, int(round(hw / (L * 0.185))))
        for i in range(m + (r % 2)):
            q = ((i + 0.5 * (1 - r % 2)) / m - 0.5) * 2
            if abs(q) > 1.02: continue
            put(axis(y) + q * hw * 0.93, y + L * 0.35, -90 + q * lerp(17, 7, t) + rng.normal(0, 3), L, L * 0.23, L * 0.23, q * 1.2, lerp(0.84, 1.10, t) * (1 - 0.30 * q * q) * (0.92 + 0.16 * rng.random()), 0.45, barb=70, shade=lerp(0.75, 0.45, t))
    for r in range(12):                                              # the head, from the nape forward to the beak
        t = r / 11; cxh = hx + lerp(0.019, -0.0195, t); rad = 0.0215 * math.sqrt(max(0.02, 1 - ((cxh - hx) / 0.0245) ** 2)); m = max(2, int(round(rad / 0.0034))); L = lerp(0.0140, 0.0078, t)
        for i in range(m + r % 2):
            q = ((i + 0.5 * (1 - r % 2)) / m - 0.5) * 2
            if abs(q) > 1.02: continue
            put(cxh, hy + q * (rad - 0.0022), q * lerp(-14, 16, t) - 14 * (1 - t) + rng.normal(0, 4), L, L * 0.27, L * 0.27, 0, lerp(1.0, 1.18, t) * (1 - 0.24 * q * q) * (0.9 + 0.2 * rng.random()), 0.4, barb=70, shade=0.4)
    bx, by = hx - 0.0215, hy - 0.0020; p = (bx - u) / 0.0215; w = 0.0056 * np.clip(1 - p, 0, 1) ** 0.62 * (1 - 0.22 * np.exp(-((p - 0.45) / 0.16) ** 2)); c = by - 0.0042 * np.clip(p, 0, 1) ** 2.2
    mb = np.clip((w - np.abs(v - c)) * n * size / 1.2 + 0.5, 0, 1) * np.clip((p + 0.22) * 12, 0, 1) * (p < 1); line = np.exp(-((v - c + 0.0012) / 0.0007) ** 2) * (p > 0.02)
    img[:] = img * (1 - mb) + (1.28 - 0.75 * line) * mb
    ex, ey = hx - 0.0085, hy + 0.0040; e = np.hypot(u - ex, (v - ey) * 1.06) / 0.0047; ring = np.exp(-((e - 1.22) / 0.17) ** 2)
    img[:] = np.where(e < 1.6, img * np.clip((e - 0.92) * 4, 0.05, 1), img) + 0.85 * ring; img[:] += 1.7 * np.exp(-(np.hypot(u - (ex - 0.0014), v - (ey + 0.0015)) / 0.0013) ** 2)
    # dust does not print evenly: the breast struck first, the wing tips barely brushed the glass
    g = np.random.default_rng(seed + 90); cloud = np.zeros((n, n))
    for k, a in ((6, 0.5), (13, 0.32), (29, 0.18)): cloud += a * np.asarray(Image.fromarray((g.random((k, k)) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC), float) / 255
    far = np.hypot(u, v - 0.03); img *= (0.80 + 0.42 * cloud) * (1.06 - 0.26 * sm_(0.10, 0.52, far))
    return img

def pack(a):
    """one byte per cell; a zero is followed by how many more there are"""
    o = bytearray(); a = a.ravel().tolist(); i = 0
    while i < len(a):
        if a[i]: o.append(a[i]); i += 1; continue
        r = 1
        while i + r < len(a) and r < 256 and a[i + r] == 0: r += 1
        o += bytes([0, r - 1]); i += r
    return bytes(o)

if __name__ == '__main__':  # python bird.py ../data/bird.bin   (NumPy, SciPy, Numba, Pillow)
    b = bird(2048, lift=0.03, tilt=math.radians(-7), centre=(0.517, 0.535), size=0.775)
    b = b.reshape(512, 4, 512, 4).mean((1, 3))[::-1]          # rows from the bottom up
    a = np.clip(b / b.max() * 225, 0, 255).astype(np.uint8); a[a < 3] = 0; open(sys.argv[1], 'wb').write(pack(a))
