"""音作りの道具。音は48kHzの数の列 (モノラルは n、ステレオは 2×n)。「輪」は、終わりと始めがつながる音。"""
import subprocess
import numpy as np

SR = 48000
luck = np.random.default_rng(7)
sec = lambda s: int(round(s * SR))
db = lambda v: 10 ** (v / 20)


def load(path, rate=1.0, start=0.0, end=None, clean=False, trim=True):
    """録音を読む。rate で速さと高さを変える。trim = 頭の無音を切る、clean = 地の雑音をけずる"""
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(int(SR / rate)), '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
    if clean: x = hush(x)
    x = x[sec(start / rate):None if end is None else sec(end / rate)].copy()
    if trim: x = x[max(0, np.flatnonzero(abs(x) > .02 * abs(x).max())[0] - 48):]
    k = min(480, len(x))
    x[-k:] *= np.linspace(1, 0, k)
    return x / abs(x).max()


def hush(x, size=1024, keep=.08):
    """静かな所の雑音を手本に、それと同じくらいの小さい音をけずる"""
    hop, w = size // 4, np.hanning(size + 1)[:-1]
    y = np.pad(x, (size, size * 2))
    at = np.arange(0, len(y) - size, hop)
    out = np.zeros(len(y))
    s = np.fft.rfft(y[at[:, None] + np.arange(size)] * w)
    loud = abs(s)
    live = loud.sum(1) > 1e-3
    floor = np.percentile(loud[live], 12, axis=0) + 1e-9
    gain = np.clip(1.25 - (2.6 * floor / (loud + 1e-9)) ** 1.5, keep, 1)
    gain = (gain + np.roll(gain, 1, 1) + np.roll(gain, -1, 1)) / 3
    y = np.fft.irfft(s * gain, size) * w
    for k, a in enumerate(at): out[a:a + size] += y[k]
    return out[size:size + len(x)] / 1.5


def shape(x, gain):
    """gain(周波数) を掛ける。輪のまま変わらない"""
    f = np.fft.rfftfreq(x.shape[-1], 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * gain(np.maximum(f, 1)), x.shape[-1])


def band(low, high, steep=2):
    """low〜high を通す。0か None なら、そちらは切らない"""
    return lambda f: (1 / np.sqrt(1 + (low / f) ** (2 * steep)) if low else 1) / np.sqrt(1 + (f / high) ** (2 * steep) if high else 1)


def tilt(slope, at=1000):
    """1オクターブごとに slope dB"""
    return lambda f: db(slope * np.log2(np.maximum(f, 20) / at))


LIGHT = lambda f: 1 - .5 / (1 + (f / 170) ** 2)      # 打つ音の低い所をひかえる。電話の小さなスピーカーでは鳴らず、ほかの音まで小さくなる


def both(*gains):
    return lambda f: np.prod([g(f) * np.ones_like(f) for g in gains], 0)


def noise(n, gain, sides=2, same=0.0):
    """輪になる雑音。same = 左右の似ているぐあい (0〜1)"""
    a = luck.standard_normal((sides, n))
    if sides == 2 and same:
        a = a * np.sqrt(1 - same) + luck.standard_normal(n) * np.sqrt(same)
    a = shape(a, gain)
    a /= a.std()
    return a if sides == 2 else a[0]


def drift(n, slow, low=0.0, high=1.0, sides=1):
    """ゆっくり動く強さ (輪)。slow = 変わる速さ (Hz)"""
    f = np.fft.rfftfreq(n, 1 / SR)
    rows = []
    for _ in range(sides):
        s = np.zeros(len(f), complex)
        k = np.flatnonzero((f > 0) & (f < slow * 3))
        s[k] = (luck.standard_normal(len(k)) + 1j * luck.standard_normal(len(k))) * np.exp(-(f[k] / slow) ** 2)
        v = np.fft.irfft(s, n)
        rows.append(np.clip(.5 + v / v.std() * .24, 0, 1) * (high - low) + low)
    return rows[0] if sides == 1 else np.array(rows)


def lay(into, x, at, gain=1.0, pan=0.0):
    """x を at (点) から重ねる。はみ出た分は頭へ回る"""
    n = into.shape[-1]
    k = (int(at) + np.arange(len(x))) % n
    if into.ndim == 1:
        np.add.at(into, k, x * gain)
    else:
        a = (pan + 1) * np.pi / 4
        np.add.at(into[0], k, x * gain * np.cos(a) * 1.414)
        np.add.at(into[1], k, x * gain * np.sin(a) * 1.414)


def ping(freqs, decays, amps, long):
    """鳴る板や棒。decays = 1/e になる秒"""
    t = np.arange(sec(long)) / SR
    x = sum(a * np.sin(2 * np.pi * f * t + luck.uniform(0, 6.28)) * np.exp(-t / d) for f, d, a in zip(freqs, decays, amps))
    x[:24] *= np.linspace(0, 1, 24)
    return x


def puff(long, gain, rise=.002, fall=.05):
    """立ち上がって消える雑音"""
    n = sec(long)
    t = np.arange(n) / SR
    return noise(n, gain, 1) * np.minimum(1, t / rise) * np.exp(-np.maximum(0, t - rise) / fall)


def crumbs(long, rate, freqs, fall, thin=.004, hard=1.0):
    """ぱらぱら。rate = 1秒の数の始め、fall = 減る速さ (秒)、freqs = 粒の高さの幅"""
    x = np.zeros(sec(long) + sec(.06))
    t = 0.0
    while True:
        t += luck.exponential(1 / max(rate * np.exp(-t / fall), .5))
        if t >= long:
            return x
        f = np.exp(luck.uniform(*np.log(freqs)))
        g = luck.pareto(2.2) * .3 + .15
        n = sec(luck.uniform(.5, 2) * thin * 6)
        k = np.arange(n) / SR
        grain = (np.sin(2 * np.pi * f * k) * .5 + luck.standard_normal(n) * .5 * hard) * np.exp(-k / (thin * luck.uniform(.4, 1.4)))
        lay(x[:], grain, sec(t) % (len(x) - n), min(g, 1.6) * np.exp(-t / fall))


def add(*layers):
    """[(音, 大きさ, 遅れ秒)] を重ねる。どれも、終わりの4分の1で静かに消す"""
    n = max(len(x) + sec(at) for x, _, at in layers)
    out = np.zeros(n)
    for x, g, at in layers:
        k = len(x) // 4
        tail = np.concatenate([np.ones(len(x) - k), np.cos(np.linspace(0, np.pi / 2, k)) ** 2])
        out[sec(at):sec(at) + len(x)] += x * tail * g
    return out


def loop(x, fade=1.0):
    """録音の終わりを頭へ溶かして、輪にする"""
    k = sec(fade)
    w = np.linspace(0, np.pi / 2, k)
    y = x[..., :-k].copy()
    y[..., :k] = x[..., :k] * np.sin(w) + x[..., -k:] * np.cos(w)
    return y


def soft(x, drive=1.0):
    """角を丸めて、少し太くする"""
    return np.tanh(x * drive) / np.tanh(drive)


def save(path, x, peak=-3.0, rms=None, ring=False, rate='128k'):
    """大きさをそろえて mp3 に。rms があれば、平均の大きさで。輪は前後に余りを付け、mp3 の頭の無音が鳴らないようにする"""
    x = np.atleast_2d(x)
    x = shape(x, band(28, None, 2)) if ring else np.array([shape(np.pad(r, (0, 2400)), both(band(36, None, 2), LIGHT))[:len(r)] for r in x])
    g = db(rms) / x.std() if rms is not None else db(peak) / abs(x).max()
    g = min(g, db(-1.5) / abs(x).max())
    x = x * g
    if ring:
        pad = sec(.1)
        x = np.concatenate([x[:, -pad:], x, x[:, :pad]], 1)
    else:
        k = min(960, x.shape[1] // 4)
        x[:, -k:] *= np.linspace(1, 0, k) ** 2
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', rate, str(path)], input=x.T.astype(np.float32).tobytes(), check=True)
