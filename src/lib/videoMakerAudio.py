# Ported from NEKOSTAGE by nekonotpoi under the MIT license.
# License: public/video-maker/konser-band/LICENSE
"""
KonserBand Audio-to-MIDI & Instrument/Vocal Gender Analyzer
Runs inside the project's local .venv (numpy + scipy + ffmpeg).
Converts .mp3 / .wav / .m4a / .ogg / .flac into:
  1. A multi-track Standard MIDI File (.mid) for character movement
  2. Detected active regions per instrument (drums, guitar, bass, keys, vocal)
  3. Vocal gender estimation ('male' | 'female' | 'unknown') from F0 pitch
The original audio file is never modified and remains the final audio for playback & MP4 export.
"""
import json
import math
import os
import struct
import subprocess
import sys
import numpy as np
from scipy.ndimage import uniform_filter1d


def decode_audio_ffmpeg(ffmpeg_bin: str, audio_path: str, sr: int = 22050) -> np.ndarray:
    cmd = [
        ffmpeg_bin, "-v", "error", "-nostdin", "-protocol_whitelist", "file",
        "-format_whitelist", "mp3,wav,mov,mp4,m4a,3gp,3g2,mj2,aac,ogg,flac,matroska,webm,aiff",
        "-i", audio_path,
        "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "pipe:1"
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
    if proc.returncode != 0 or len(proc.stdout) < 4:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"ffmpeg decode failed: {err}")
    return np.frombuffer(proc.stdout, dtype=np.float32).copy()


def stft_mag(y: np.ndarray, n_fft: int = 1024, hop: int = 512) -> np.ndarray:
    if len(y) < n_fft:
        y = np.pad(y, (0, n_fft - len(y)))
    n_frames = 1 + (len(y) - n_fft) // hop
    shape = (n_frames, n_fft)
    strides = (y.strides[0] * hop, y.strides[0])
    frames = np.lib.stride_tricks.as_strided(y, shape=shape, strides=strides)
    win = np.hanning(n_fft).astype(np.float32)
    spec = np.fft.rfft(frames * win, axis=1)
    return np.abs(spec).astype(np.float32)


def find_peaks(flux: np.ndarray, fdt: float, min_gap: float, thresh_k: float, floor_frac: float) -> list:
    if len(flux) < 3:
        return []
    win = max(3, int(0.35 / fdt))
    local_mean = uniform_filter1d(flux.astype(np.float64), size=win, mode="nearest")
    floor = float(np.max(flux)) * floor_frac
    out = []
    last_t = -10.0
    for i in range(1, len(flux) - 1):
        v = float(flux[i])
        if v > flux[i - 1] and v >= flux[i + 1] and v > local_mean[i] * thresh_k and v > floor:
            t = i * fdt
            if t - last_t >= min_gap:
                out.append(round(t, 3))
                last_t = t
    return out


def estimate_bpm(flux: np.ndarray, fdt: float) -> float:
    if len(flux) < 64:
        return 120.0
    x = flux.astype(np.float64) - np.mean(flux)
    min_lag = max(1, int(60.0 / 180.0 / fdt))
    max_lag = min(len(x) - 1, int(60.0 / 70.0 / fdt))
    best_lag, best_score = min_lag, -1e18
    for lag in range(min_lag, max_lag + 1):
        s = float(np.dot(x[:-lag], x[lag:]))
        if s > best_score:
            best_score = s
            best_lag = lag
    bpm = 60.0 / (best_lag * fdt)
    while bpm < 80.0:
        bpm *= 2.0
    while bpm > 175.0:
        bpm *= 0.5
    return round(bpm, 1)


def env_to_regions(env: np.ndarray, dt: float, thresh: float, min_dur: float = 0.6, merge_gap: float = 0.85) -> list:
    active = env > thresh
    regs = []
    start = None
    for i, on in enumerate(active):
        t = i * dt
        if on and start is None:
            start = t
        elif not on and start is not None:
            if t - start >= min_dur:
                regs.append([round(start, 2), round(t, 2)])
            start = None
    if start is not None:
        end_t = len(active) * dt
        if end_t - start >= min_dur:
            regs.append([round(start, 2), round(end_t, 2)])
    merged = []
    for s, e in regs:
        if merged and s - merged[-1][1] <= merge_gap:
            merged[-1][1] = e
        else:
            merged.append([s, e])
    return merged


def detect_vocal_gender(y: np.ndarray, sr: int, vocal_env: np.ndarray, env_dt: float) -> tuple[str, float]:
    """Estimate vocal F0 on active vocal frames with sub-harmonic octave check: <172 Hz => male, >=172 Hz => female."""
    win = int(0.050 * sr)  # 50ms
    hop = int(0.020 * sr)  # 20ms
    min_lag = max(1, int(sr / 330.0))  # 330 Hz
    max_lag = min(win - 2, int(sr / 75.0))  # 75 Hz
    f0s = []
    n_frames = max(0, (len(y) - win) // hop)
    step = max(1, n_frames // 400)
    for idx in range(0, n_frames, step):
        t = (idx * hop) / sr
        ei = min(len(vocal_env) - 1, int(t / env_dt))
        if vocal_env[ei] < 0.25:
            continue
        seg = y[idx * hop: idx * hop + win]
        seg = seg - np.mean(seg)
        energy = float(np.dot(seg, seg))
        if energy < 1e-4:
            continue
        ac = np.correlate(seg, seg, mode="full")[win - 1:]
        sub = ac[min_lag:max_lag + 1]
        if len(sub) == 0:
            continue
        peak_i = int(np.argmax(sub))
        best_lag = min_lag + peak_i
        best_val = float(sub[peak_i])
        # Sub-harmonic check: if 2x lag (octave below) is also strong, prefer the lower fundamental
        oct_lag = best_lag * 2
        if oct_lag <= max_lag and ac[oct_lag] >= 0.62 * best_val:
            best_lag = oct_lag
            best_val = float(ac[oct_lag])
        clarity = best_val / (energy + 1e-9)
        if clarity > 0.32:
            f0 = sr / float(best_lag)
            if 75.0 <= f0 <= 330.0:
                f0s.append(f0)
    if len(f0s) < 6:
        return "unknown", 0.0
    arr = np.array(f0s, dtype=np.float32)
    male_frac = float(np.mean(arr < 168.0))
    female_frac = float(np.mean(arr >= 188.0))
    med = float(np.median(arr))
    if male_frac >= 0.38 and female_frac >= 0.38:
        return "duet", round(med, 1)
    return ("male" if (med < 172.0 or male_frac > female_frac * 1.3) else "female"), round(med, 1)


def write_vlq(val: int) -> bytes:
    val = max(0, int(val))
    buf = [val & 0x7F]
    val >>= 7
    while val:
        buf.append((val & 0x7F) | 0x80)
        val >>= 7
    buf.reverse()
    return bytes(buf)


def build_midi_track(events: list, name: str = "") -> bytes:
    """events: list of (tick, status_and_data_bytes)"""
    raw = bytearray()
    if name:
        nb = name.encode("ascii", errors="ignore")[:64]
        raw += write_vlq(0) + bytes([0xFF, 0x03]) + write_vlq(len(nb)) + nb
    events.sort(key=lambda x: x[0])
    last_t = 0
    for tick, msg in events:
        dt = max(0, tick - last_t)
        last_t = tick
        raw += write_vlq(dt) + msg
    raw += write_vlq(0) + b"\xFF\x2F\x00"
    return b"MTrk" + struct.pack(">I", len(raw)) + bytes(raw)


def write_midi_file(out_path: str, bpm: float, drum_hits: dict, parts: dict):
    ppq = 480
    us_per_beat = int(round(60_000_000.0 / max(40.0, bpm)))
    sec_to_tick = lambda s: max(0, int(round(s * (bpm / 60.0) * ppq)))

    # Track 0: Tempo map
    tempo_bytes = bytes([0xFF, 0x51, 0x03, (us_per_beat >> 16) & 0xFF, (us_per_beat >> 8) & 0xFF, us_per_beat & 0xFF])
    trk0 = build_midi_track([(0, tempo_bytes)], "Tempo")

    # Track 1: Drums (Channel 9)
    drum_ev = []
    gm_drum = {"kick": 36, "snare": 38, "hat": 42, "crash": 49}
    for k, note in gm_drum.items():
        for t in drum_hits.get(k, []):
            tk = sec_to_tick(t)
            drum_ev.append((tk, bytes([0x99, note, 100])))
            drum_ev.append((tk + 120, bytes([0x89, note, 0])))
    trk_drums = build_midi_track(drum_ev, "Drums")

    # Instrument tracks: Vocal (ch 0), Bass (ch 1), Guitar (ch 2), Keys (ch 3), Violin (ch 4), Flute (ch 5)
    inst_cfg = [
        ("vocal", 0, 53, 64, "Vocal"),
        ("vocal_m", 0, 52, 60, "VocalMale"),
        ("bass", 1, 33, 40, "Bass"),
        ("guitar", 2, 29, 55, "Guitar"),
        ("keys", 3, 0, 60, "Keys"),
        ("violin", 4, 40, 69, "Violin"),
        ("flute", 5, 73, 72, "Flute"),
    ]
    tracks = [trk0, trk_drums]
    for key, ch, prog, note, title in inst_cfg:
        ev = [(0, bytes([0xC0 | ch, prog]))]
        for s, e in parts.get(key, []):
            ts, te = sec_to_tick(s), max(sec_to_tick(s) + 120, sec_to_tick(e))
            ev.append((ts, bytes([0x90 | ch, note, 95])))
            ev.append((te, bytes([0x80 | ch, note, 0])))
        tracks.append(build_midi_track(ev, title))

    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), ppq)
    with open(out_path, "wb") as f:
        f.write(header)
        for trk in tracks:
            f.write(trk)


def analyze_to_midi(audio_path: str, midi_out: str, ffmpeg_bin: str) -> dict:
    sr = 22050
    y = decode_audio_ffmpeg(ffmpeg_bin, audio_path, sr=sr)
    duration = round(len(y) / float(sr), 3)
    hop = 512
    n_fft = 1024
    fdt = hop / float(sr)
    mag = stft_mag(y, n_fft=n_fft, hop=hop)
    freqs = np.fft.rfftfreq(n_fft, 1.0 / sr)

    def band_energy(lo: float, hi: float) -> np.ndarray:
        mask = (freqs >= lo) & (freqs <= hi)
        if not np.any(mask):
            return np.zeros(mag.shape[0], dtype=np.float32)
        return np.sqrt(np.mean(mag[:, mask] ** 2, axis=1))

    def band_flux(e: np.ndarray) -> np.ndarray:
        d = np.diff(e, prepend=e[0])
        return np.maximum(0.0, d)

    e_kick = band_energy(30, 150)
    e_snare = band_energy(150, 320) * 0.45 + band_energy(1000, 4000) * 0.85
    e_hat = band_energy(6000, 10500)
    e_crash = band_energy(4500, 10500)

    e_bass = band_energy(55, 220)
    e_guitar = band_energy(280, 2400)
    e_low_mid = band_energy(250, 1200)
    e_hi_mid = band_energy(1500, 4000)
    e_vhi_mid = band_energy(1800, 4500)
    e_keys = uniform_filter1d(e_hi_mid.astype(np.float64), size=max(3, int(0.35 / fdt)))
    e_vocal = band_energy(320, 3000)
    e_full = band_energy(40, 10000)

    # Violin: strong upper harmonic presence (1800-4500 Hz) relative to low-mid + high crest
    mask_vln = (freqs >= 1800) & (freqs <= 4500)
    vln_mag = mag[:, mask_vln] if np.any(mask_vln) else mag
    vln_crest = np.max(vln_mag, axis=1) / (np.mean(vln_mag, axis=1) + 1e-6)
    vln_ratio = e_vhi_mid / (e_low_mid + 1e-6)
    e_violin = uniform_filter1d((e_vhi_mid * (vln_ratio > 0.62) * (vln_crest > 5.0)).astype(np.float64), size=max(3, int(0.45 / fdt)))

    # Flute: pure-tone sinusoidal dominance in 650-2500 Hz (top1 bin / total band power)
    mask_flt = (freqs >= 650) & (freqs <= 2500)
    fm_pow = (mag[:, mask_flt] ** 2) if np.any(mask_flt) else (mag ** 2)
    flute_dom = np.max(fm_pow, axis=1) / (np.sum(fm_pow, axis=1) + 1e-9)
    e_flute = uniform_filter1d((band_energy(650, 2500) * (flute_dom > 0.62)).astype(np.float64), size=max(3, int(0.40 / fdt)))

    f_kick = band_flux(e_kick)
    f_snare = band_flux(e_snare)
    f_hat = band_flux(e_hat)
    f_crash = band_flux(e_crash)
    f_full = band_flux(e_full)

    kick = find_peaks(f_kick, fdt, 0.14, 1.65, 0.14)
    snare = find_peaks(f_snare, fdt, 0.16, 1.60, 0.14)
    hat = find_peaks(f_hat, fdt, 0.08, 1.45, 0.10)
    crash = find_peaks(f_crash, fdt, 1.40, 2.50, 0.35)
    hits = find_peaks(f_full, fdt, 0.10, 1.45, 0.10)
    bpm = estimate_bpm(f_kick + 0.6 * f_snare, fdt)

    # Downsample envelopes to ~20 Hz (env_dt = 0.05s)
    step = max(1, int(round(0.05 / fdt)))
    env_dt = step * fdt
    global_ref = max(float(np.percentile(e_full, 95)), 1e-6)
    def norm_env(arr: np.ndarray, ref_scale: float = 1.0) -> np.ndarray:
        sub = arr[::step].astype(np.float32)
        denom = max(float(np.percentile(sub, 95)) if len(sub) else 1.0, global_ref * ref_scale, 1e-6)
        return np.clip(sub / denom, 0.0, 1.0)

    env = norm_env(e_full, 1.0)
    v_env = norm_env(uniform_filter1d(e_vocal.astype(np.float64), size=max(3, int(0.25 / fdt))), 0.35)
    lip_env = norm_env(uniform_filter1d(e_vocal.astype(np.float64), size=3), 0.35)
    b_env = norm_env(uniform_filter1d(e_bass.astype(np.float64), size=max(3, int(0.25 / fdt))), 0.45)
    g_env = norm_env(uniform_filter1d(e_guitar.astype(np.float64), size=max(3, int(0.22 / fdt))), 0.35)
    k_env = norm_env(e_keys, 0.45)
    vln_env = norm_env(e_violin, 0.40)
    flt_env = norm_env(e_flute, 0.35)

    # Drum active regions from detected hits
    drum_all = sorted(kick + snare)
    drum_regs = []
    for t in drum_all:
        if drum_regs and t - drum_regs[-1][1] <= 1.8:
            drum_regs[-1][1] = round(t + 0.4, 2)
        else:
            drum_regs.append([round(max(0.0, t - 0.15), 2), round(t + 0.4, 2)])
    drum_regs = [[s, min(duration, e)] for s, e in drum_regs if e - s >= 0.7]

    vox_regs = env_to_regions(v_env, env_dt, 0.25) if float(np.percentile(v_env, 85)) > 0.28 else []
    vocal_gender, vocal_f0 = detect_vocal_gender(y, sr, v_env, env_dt) if vox_regs else ("unknown", 0.0)

    # Keys require bright harmonic ratio (1500-4000 vs 250-1200) so guitar+vocal doesn't false-trigger
    keys_ratio_p85 = float(np.percentile(e_hi_mid / (e_low_mid + 1e-6), 85))
    vln_ratio_p85 = float(np.percentile(vln_ratio, 85))
    flt_dom_p85 = float(np.percentile(flute_dom, 85))
    has_keys = keys_ratio_p85 > 0.58 and float(np.percentile(k_env, 85)) > 0.35
    has_violin = vln_ratio_p85 > 0.65 and float(np.percentile(vln_env, 90)) > 0.35
    has_flute = flt_dom_p85 > 0.65 and float(np.percentile(flt_env, 92)) > 0.35

    # Instrument presence detection (referenced against global mix energy)
    parts = {
        "drums": drum_regs,
        "bass": env_to_regions(b_env, env_dt, 0.26) if float(np.percentile(b_env, 85)) > 0.35 else [],
        "guitar": env_to_regions(g_env, env_dt, 0.26) if float(np.percentile(g_env, 85)) > 0.28 else [],
        "keys": env_to_regions(k_env, env_dt, 0.30) if has_keys else [],
        "violin": env_to_regions(vln_env, env_dt, 0.35, min_dur=1.2) if has_violin else [],
        "flute": env_to_regions(flt_env, env_dt, 0.38, min_dur=1.2) if has_flute else [],
        "vocal": vox_regs if vocal_gender in ("female", "duet", "unknown") else [],
        "vocal_m": vox_regs if vocal_gender in ("male", "duet") else [],
    }

    # Auto genre & stage preset estimation
    kick_rate = len(kick) / max(1.0, duration)
    if bpm >= 142 and kick_rate > 1.8 and parts["guitar"]:
        genre, stage_preset = "metal", "club"
    elif bpm >= 122 and not parts["guitar"] and kick_rate > 1.4:
        genre, stage_preset = "edm", "idol"
    elif bpm < 92:
        genre, stage_preset = "ballad", "festival"
    elif parts["violin"] or parts["flute"]:
        genre, stage_preset = "jazz", "club"
    else:
        genre, stage_preset = "pop", "festival"

    # Waveform (~2000 points)
    w_bins = min(2000, max(120, int(duration * 12)))
    chunks = np.array_split(np.abs(y), w_bins)
    wave = [round(float(np.max(c)) if len(c) else 0.0, 4) for c in chunks]
    w_max = max(wave) if wave else 1.0
    if w_max > 0:
        wave = [round(v / w_max, 4) for v in wave]

    write_midi_file(midi_out, bpm, {"kick": kick, "snare": snare, "hat": hat, "crash": crash}, parts)

    return {
        "duration": duration,
        "bpm": bpm,
        "kick": kick,
        "snare": snare,
        "hat": hat,
        "crash": crash,
        "hits": hits,
        "env": [round(float(v), 4) for v in env],
        "vocal_env": [round(float(v), 4) for v in v_env],
        "lip_env": [round(float(v), 4) for v in lip_env],
        "env_dt": env_dt,
        "wave": wave,
        "detected_parts": parts,
        "vocal_gender": vocal_gender,
        "vocal_f0_hz": vocal_f0,
        "genre": genre,
        "stage_preset": stage_preset,
        "midi_file": os.path.basename(midi_out),
    }


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.stderr.write("Usage: audio_to_midi.py <audio_path> <midi_out> [ffmpeg_bin]\n")
        sys.exit(2)
    audio_p = sys.argv[1]
    midi_p = sys.argv[2]
    ff = sys.argv[3] if len(sys.argv) > 3 else "ffmpeg"
    res = analyze_to_midi(audio_p, midi_p, ff)
    sys.stdout.write(json.dumps(res))
