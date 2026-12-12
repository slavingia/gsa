"""Synthesizes the prototype's interface sounds.

Every sound is generated here from sine tones and filtered noise, so there is nothing to license
and each one can be retuned by editing its recipe and running:

    python3 scripts/make_sfx.py

The tonal sounds share one key (D major pentatonic) so they sit together. Loudness is baked into
the files, because some browsers ignore per-player volume.
"""
import os
import wave

import numpy as np
from scipy import signal

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "sfx")
rng = np.random.default_rng(20261211)

D4, A4, D5, E5, FS5, A5, B5, D6 = 293.66, 440.0, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66


def t(dur):
    return np.arange(int(SR * dur)) / SR


def env(dur, attack=0.002, tau=0.03):
    """Fast linear attack, then exponential decay with time constant tau."""
    x = t(dur)
    return np.minimum(x / attack, 1.0) * np.exp(-np.maximum(x - attack, 0) / tau)


def glide(f0, f1, dur, curve=0.02):
    """Sine whose pitch moves from f0 to f1, quickly at first."""
    x = t(dur)
    f = f1 + (f0 - f1) * np.exp(-x / curve)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def mallet(freq, dur, tau=0.16, bright=0.22):
    """A soft mallet note: fundamental, the marimba's 4th partial and a touch of bell."""
    x = t(dur)
    tone = np.sin(2 * np.pi * freq * x) * np.exp(-x / tau)
    tone += bright * np.sin(2 * np.pi * freq * 4 * x) * np.exp(-x / (tau * 0.22))
    tone += 0.06 * np.sin(2 * np.pi * freq * 2.76 * x) * np.exp(-x / (tau * 0.5))
    return tone * np.minimum(x / 0.003, 1.0)


def noise(dur):
    return rng.standard_normal(int(SR * dur))


def band(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def lowpass(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, btype="low", fs=SR, output="sos"), x)


def highpass(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, btype="high", fs=SR, output="sos"), x)


def sweep(dur, f0, f1, width=0.9):
    """Noise through a band whose centre moves from f0 to f1: cloth, air, paper."""
    n = int(SR * dur)
    src = noise(dur)
    out = np.zeros(n)
    hop = 256
    win = np.hanning(hop * 2)
    for i in range(0, n - hop * 2, hop):
        c = f0 * (f1 / f0) ** (i / n)
        seg = band(src[max(0, i - 2048): i + hop * 2], c / (1 + width), min(c * (1 + width), SR / 2 - 200))[-hop * 2:]
        out[i: i + hop * 2] += seg * win
    return out


def place(parts, dur):
    """Mix (start_seconds, samples, gain) parts into one buffer."""
    out = np.zeros(int(SR * dur))
    for start, x, gain in parts:
        i = int(SR * start)
        x = x[: len(out) - i]
        out[i: i + len(x)] += x * gain
    return out


def room(x, size=0.09, mix=0.12):
    """A small, dark room so the sounds do not feel pasted on."""
    ir = noise(size) * np.exp(-t(size) / (size / 4))
    ir = lowpass(ir, 3800)
    ir /= np.sqrt(np.sum(ir ** 2))
    wet = signal.fftconvolve(x, ir)
    dry = np.concatenate([x, np.zeros(len(wet) - len(x))])
    return dry + wet * mix


def finish(x, peak_db, fade=0.004):
    x = highpass(x, 40)
    n = int(SR * fade)
    x[:8] *= np.linspace(0, 1, 8)
    x[-n:] *= np.linspace(1, 0, n)
    return x / np.max(np.abs(x)) * 10 ** (peak_db / 20)


RECIPES = {}


def sound(name, peak_db):
    def wrap(fn):
        RECIPES[name] = (fn, peak_db)
        return fn
    return wrap


@sound("tap", -17)
def tap():
    """A button or row press: a soft, round tick."""
    body = glide(1250, 760, 0.05, 0.012) * env(0.05, 0.0015, 0.011)
    click = band(noise(0.012), 2200, 6000) * env(0.012, 0.0005, 0.003)
    return lowpass(place([(0, body, 1.0), (0, click, 0.18)], 0.06), 5200)


@sound("back", -18)
def back():
    """Going back or closing: the tap, a little lower and softer."""
    body = glide(820, 470, 0.06, 0.016) * env(0.06, 0.002, 0.014)
    return lowpass(body, 3600)


@sound("select", -17)
def select():
    """Choosing a tab, a segment or a person: one small pop."""
    body = glide(1020, A5, 0.09, 0.008) * env(0.09, 0.002, 0.024)
    over = np.sin(2 * np.pi * A5 * 2 * t(0.09)) * env(0.09, 0.002, 0.010)
    return place([(0, body, 1.0), (0, over, 0.16)], 0.1)


@sound("toggleOn", -16)
def toggle_on():
    """A switch turning on: two quick notes going up."""
    a = mallet(E5, 0.06, 0.018, 0.12)
    b = mallet(A5, 0.10, 0.030, 0.12)
    return place([(0, a, 0.8), (0.048, b, 1.0)], 0.17)


@sound("toggleOff", -17)
def toggle_off():
    """A switch turning off: the same two notes going down."""
    a = mallet(A5, 0.06, 0.018, 0.10)
    b = mallet(E5, 0.10, 0.028, 0.10)
    return place([(0, a, 0.8), (0.048, b, 0.9)], 0.17)


@sound("tick", -19)
def tick():
    """One step of a check completing, or a code renewing."""
    hi = np.sin(2 * np.pi * 2350 * t(0.03)) * env(0.03, 0.0008, 0.005)
    mid = np.sin(2 * np.pi * D6 * t(0.03)) * env(0.03, 0.0008, 0.008)
    click = highpass(noise(0.006), 3000) * env(0.006, 0.0004, 0.0015)
    return place([(0, hi, 0.6), (0, mid, 0.7), (0, click, 0.07)], 0.04)


@sound("cardOut", -14)
def card_out():
    """A card sliding up out of the denim pocket."""
    cloth = sweep(0.22, 520, 3600)
    shape = np.sin(np.pi * np.minimum(t(0.22) / 0.22, 1.0) ** 0.6) ** 1.6
    lift = glide(300, 540, 0.2, 0.09) * env(0.2, 0.03, 0.07)
    return place([(0, cloth * shape, 1.0), (0.01, lift, 0.10)], 0.24)


@sound("cardIn", -15)
def card_in():
    """A card settling back into the pocket."""
    cloth = sweep(0.15, 3000, 480)
    shape = np.sin(np.pi * np.minimum(t(0.15) / 0.15, 1.0) ** 0.8) ** 1.4
    thud = glide(150, 88, 0.12, 0.03) * env(0.12, 0.003, 0.035)
    return place([(0, cloth * shape, 0.8), (0.10, thud, 1.0)], 0.26)


@sound("stamp", -9)
def stamp():
    """The seal landing on a card: a soft, weighty thunk."""
    thump = glide(128, 64, 0.22, 0.035) * env(0.22, 0.002, 0.05)
    knock = band(noise(0.05), 260, 1300) * env(0.05, 0.001, 0.012)
    snap = highpass(noise(0.008), 2500) * env(0.008, 0.0004, 0.002)
    return room(place([(0, thump, 1.0), (0, knock, 0.42), (0, snap, 0.10)], 0.24), 0.11, 0.16)


@sound("success", -11)
def success():
    """Something verified or granted: three mallet notes rising, D A D."""
    notes = [(0.00, mallet(D5, 0.55, 0.17), 0.80), (0.085, mallet(A5, 0.55, 0.18), 0.85), (0.17, mallet(D6, 0.7, 0.22, 0.16), 1.0)]
    return room(place(notes, 0.9), 0.16, 0.18)


@sound("send", -14)
def send():
    """A request leaving: air moving up and away."""
    air = sweep(0.32, 420, 5200, 0.7)
    shape = np.sin(np.pi * np.minimum(t(0.32) / 0.32, 1.0) ** 0.55) ** 1.5
    rise = glide(A4, A5, 0.3, 0.14) * env(0.3, 0.05, 0.09)
    return place([(0, air * shape, 1.0), (0, rise, 0.09)], 0.34)


@sound("end", -13)
def end():
    """Access ended: two notes stepping down, calm rather than alarming."""
    return room(place([(0.0, mallet(A5, 0.3, 0.11, 0.14), 0.9), (0.10, mallet(D5, 0.45, 0.16, 0.14), 1.0)], 0.6), 0.12, 0.14)


@sound("nope", -15)
def nope():
    """A button that cannot act yet: two low, muted knocks."""
    k = glide(232, 196, 0.07, 0.02) * env(0.07, 0.003, 0.022)
    k += 0.25 * np.sin(2 * np.pi * 392 * t(0.07)) * env(0.07, 0.003, 0.012)
    return lowpass(place([(0, k, 1.0), (0.085, k, 0.85)], 0.17), 1800)


def write(name, x):
    os.makedirs(OUT, exist_ok=True)
    pcm = np.int16(np.clip(x, -1, 1) * 32767)
    with wave.open(os.path.join(OUT, f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    for name, (fn, peak_db) in RECIPES.items():
        x = finish(fn(), peak_db)
        write(name, x)
        rms = 20 * np.log10(np.sqrt(np.mean(x ** 2)))
        spec = np.abs(np.fft.rfft(x))
        centroid = np.sum(spec * np.fft.rfftfreq(len(x), 1 / SR)) / np.sum(spec)
        print(f"{name:10s} {len(x) / SR * 1000:5.0f} ms  peak {peak_db:5.1f} dBFS  rms {rms:6.1f} dBFS  centre {centroid:5.0f} Hz")
