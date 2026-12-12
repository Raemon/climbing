"""score.py: the score's instruments, cut from recordings of a real orchestra and written to src/samples as m_*.mp3.

Sources: VSCO 2 Community Edition (Versilian Studios, CC0), FluidR3 GM (MIT) for the choir. Each note is trimmed to its
onset, retuned to the exact pitch it is named for, brought to its instrument's loudness, and encoded mono. A few sounds
are put together here from several recordings (a brass braam, an orchestral impact, a reversed riser) or made from
scratch (a Shepard tone that rises for ever, one octave every four bars).

usage: python3 tools/score.py VSCO_DIR [FLUIDR3_SF2]
  get VSCO_DIR with: git clone --depth 1 --filter=blob:none https://github.com/sgossner/VSCO-2-CE.git
needs: numpy, scipy, soundfile, librosa, mido, ffmpeg, fluidsynth
"""
import os, sys, subprocess, tempfile
import numpy as np, soundfile as sf, librosa, mido

SR = 44100
BPM = 84
BAR = 60 / BPM * 4
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'src', 'samples')
V = sys.argv[1] if len(sys.argv) > 1 else 'VSCO-2-CE'
SF2 = sys.argv[2] if len(sys.argv) > 2 else '/usr/share/sounds/sf2/FluidR3_GM.sf2'
TMP = tempfile.mkdtemp()

# instrument: (folder, [(file, detected midi, named midi)], seconds kept, fade out, loudness (rms dBFS), rate, kbps)
PITCHED = {
    'cb': ('Strings/Solo Contrabass/SusNV', [('BKCtbss_SusNV_G0_v1_rr1.wav', None, 31), ('BKCtbss_SusNV_A#0_v1_rr1.wav', None, 34),
                                             ('BKCtbss_SusNV_C1_v1_rr1.wav', None, 36), ('BKCtbss_SusNV_D1_v1_rr1.wav', None, 38)], 7.0, 1.2, -18, 32000, 40),
    'vc': ('Strings/Cello Section/susvib', [('susvib_G1_v1_1.wav', None, 43), ('susvib_D2_v1_1.wav', None, 50), ('susvib_F2_v1_1.wav', None, 53),
                                            ('susvib_A2_v1_1.wav', None, 57), ('susvib_C3_v1_1.wav', None, 60), ('susvib_E3_v1_1.wav', None, 64)], 6.0, 1.0, -19, 32000, 40),
    'tr': ('Strings/Violin Section/Trem', [('VlnEns_Trem_D3_v1.wav', None, 62), ('VlnEns_Trem_A3_v1.wav', None, 69),
                                           ('VlnEns_Trem_E4_v1.wav', None, 76), ('VlnEns_Trem_B4_v1.wav', None, 83)], 5.0, 0.8, -20, 32000, 40),
    'sp': ('Strings/Cello Section/spic', [('spic_C1_v2_RR1.wav', None, 36), ('spic_E1_v2_RR1.wav', None, 40), ('spic_G1_v2_RR1.wav', None, 43),
                                          ('spic_B1_v2_RR1.wav', None, 47), ('spic_D2_v2_RR1.wav', None, 50), ('spic_F2_v2_RR1.wav', None, 53),
                                          ('spic_C3_v2_RR1.wav', None, 60)], 0.9, 0.4, -16, 32000, 48),
    'hn': ('Brass/F Horn/sus', [('MOHorn_sus_F2_v2_1.wav', None, 53), ('MOHorn_sus_A2_v2_1.wav', None, 57), ('MOHorn_sus_C3_v2_1.wav', None, 60),
                                ('MOHorn_sus_D4_v1_1.wav', None, 74)], 5.5, 1.0, -19, 32000, 40),
    'vl': ('Strings/Solo Violin/Arco Vib', [('LLVln_ArcoVib_G4_p.wav', None, 67), ('LLVln_ArcoVib_C5_p.wav', None, 72),
                                            ('LLVln_ArcoVib_E5_p.wav', None, 76), ('LLVln_ArcoVib_A5_p.wav', None, 81)], 4.5, 0.8, -20, 32000, 48),
    'pn': ('Keys/Upright Piano', [('Player_dyn1_rr1_008.wav', None, 37)] + [('Player_dyn2_rr1_%03d.wav' % ((m - 21) // 2), None, m) for m in (61, 65, 69, 73, 77, 81, 85)],
           3.6, 1.2, -18, 32000, 48),
}
PERC = {
    # name: (file, start offset s, seconds, fade, retune (detected, target) or None, peak dBFS, rate, kbps)
    'bd': ('VSCO 1 Percussion/drums/bass/bdrum_ff_1.wav', 0, 2.2, 1.0, None, -1, 32000, 56),
    'bdm': ('VSCO 1 Percussion/drums/bass/bdrum_muted_mp_1.wav', 0, 0.7, 0.3, None, -1, 32000, 48),
    'tlo': ('Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum.wav', 0, 3.0, 1.5, (29.65, 31), -1, 32000, 48),
    'thi': ('Percussion/Timpani/Timpani2_Hit_v3_rr1_Sum.wav', 0, 3.0, 1.5, (34.45, 36), -1, 32000, 48),
    'gong': ('VSCO 1 Percussion/varMetal/Gong/gong_hit_mf.wav', 0, 7.0, 3.0, None, -1, 32000, 48),
    'anvil': ('Percussion/Anvil_Hit1_v2_Sum.wav', 0, 1.2, 0.6, None, -1, 44100, 64),
    'bell1': ('Miscellania Raw/Misc 2/NepaleseBells/fx1_short_r01_main.wav', 0, 2.2, 0.8, (80.65, 80), -1, 44100, 56),
    'bell2': ('Miscellania Raw/Misc 2/NepaleseBells/fx1_short_r03_main.wav', 0, 2.3, 0.8, (61.65, 60), -1, 44100, 56),
    'roll': ('VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll2_cresc.wav', 9.6 - BAR - 0.2, BAR + 0.2, 0.3, None, -1, 44100, 56),
}


def load(path):
    x, sr = sf.read(path, always_2d=True)
    x = x.mean(1)
    if sr != SR: x = librosa.resample(x, orig_sr=sr, target_sr=SR)
    return x


def detect(x):
    a = int(len(x) * 0.15)
    seg = x[a:a + SR * 2].astype(np.float32)
    f0, _, _ = librosa.pyin(seg, fmin=25, fmax=2500, sr=SR, frame_length=8192)
    f0 = f0[~np.isnan(f0)]
    return float(librosa.hz_to_midi(np.median(f0)))


def retune(x, det, target):
    if det is None or abs(target - det) < 0.01: return x
    ratio = 2 ** ((target - det) / 12)
    return librosa.resample(x, orig_sr=SR, target_sr=SR / ratio)


def onset(x, k=0.02):
    pk = np.max(np.abs(x)) or 1
    i = int(np.argmax(np.abs(x) > pk * k))
    return max(0, i - int(0.003 * SR))


def shape(x, sec, fade, fade_in=0.002):
    x = x[:int(sec * SR)].copy()
    n = len(x)
    fi = int(fade_in * SR)
    if fi: x[:fi] *= np.linspace(0, 1, fi)
    fo = min(n, int(fade * SR))
    x[n - fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
    return x


def rms_db(x):
    a = int(len(x) * 0.1)
    seg = x[a:int(len(x) * 0.7)] if len(x) > SR * 0.5 else x
    return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-12)


def to_rms(x, db): return x * 10 ** ((db - rms_db(x)) / 20)


def to_peak(x, db): return x * 10 ** (db / 20) / (np.max(np.abs(x)) + 1e-12)


def limit(x, ceil=0.98):
    pk = np.max(np.abs(x))
    return x * (ceil / pk) if pk > ceil else x


def write(name, x, rate=32000, kbps=48):
    wav = os.path.join(TMP, name + '.wav')
    sf.write(wav, limit(x).astype(np.float32), SR)
    out = os.path.join(OUT, 'm_' + name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', str(rate), '-b:a', '%dk' % kbps, out], check=True)
    print('%-14s %5.2fs %6.1f KiB' % (name, len(x) / SR, os.path.getsize(out) / 1024))


def pitched():
    for inst, (folder, notes, sec, fade, db, rate, kbps) in PITCHED.items():
        for f, det, m in notes:
            x = load(os.path.join(V, folder, f))
            d = det if det is not None else detect(x)
            d += 12 * round((m - d) / 12)  # (the tracker sometimes hears the octave below)
            if abs(d - m) > 0.6: raise SystemExit('%s: heard %.2f, named %d' % (f, d, m))
            x = retune(x, d, m)
            x = x[onset(x):]
            x = shape(x, sec, fade)
            write('%s_%d' % (inst, m), to_rms(x, db) if inst not in ('pn', 'sp') else to_peak(x, -1), rate, kbps)


def perc():
    for name, (f, off, sec, fade, tune, pk, rate, kbps) in PERC.items():
        x = load(os.path.join(V, f))
        if tune: x = retune(x, *tune)
        x = x[int(off * SR):]
        x = x[onset(x):] if off == 0 else x
        write(name, to_peak(shape(x, sec, fade, 0.001 if off == 0 else 0.3), pk), rate, kbps)


def choir():
    # FluidR3's choir, oohs and aahs together, rendered one note at a time
    for m in (55, 62, 67, 72):
        mid = mido.MidiFile(ticks_per_beat=480)
        tr = mido.MidiTrack(); mid.tracks.append(tr)
        tr.append(mido.Message('program_change', channel=0, program=52, time=0))
        tr.append(mido.Message('program_change', channel=1, program=53, time=0))
        tr.append(mido.Message('control_change', channel=0, control=91, value=0, time=0))
        tr.append(mido.Message('control_change', channel=1, control=91, value=0, time=0))
        tr.append(mido.Message('note_on', channel=0, note=m, velocity=80, time=0))
        tr.append(mido.Message('note_on', channel=1, note=m, velocity=70, time=0))
        tr.append(mido.Message('note_off', channel=0, note=m, velocity=0, time=480 * 10))
        tr.append(mido.Message('note_off', channel=1, note=m, velocity=0, time=0))
        mp, wav = os.path.join(TMP, 'c.mid'), os.path.join(TMP, 'c.wav')
        mid.save(mp)
        subprocess.run(['fluidsynth', '-ni', '-g', '0.6', '-R', '0', '-C', '0', '-r', str(SR), '-F', wav, SF2, mp], check=True, capture_output=True)
        x = load(wav)
        x = x[onset(x):]
        write('ch_%d' % m, to_rms(shape(x, 5.5, 1.2), -20), 32000, 40)


def braam():
    # the low brass and the basses together on C2, driven hard, the filter thrown open and closed
    parts = [('Brass/Tuba/sus/Tuba3_sus_A#0_v3_rr1_Mid.wav', 33.95, 36, 1.0), ('Brass/Tenor Trombone/sus/tenortbn_sus_A#1_v3_1.wav', 46.05, 48, 0.8),
             ('Brass/Tenor Trombone/sus/tenortbn_sus_F1_v3_1.wav', 41.05, 43, 0.7), ('Brass/F Horn/sus/MOHorn_sus_C3_v2_1.wav', 60.05, 60, 0.4),
             ('Strings/Solo Contrabass/SusNV/BKCtbss_SusNV_C1_v3_rr1.wav', None, 36, 0.6), ('Strings/Cello Section/susvib/susvib_C1_v3_1.wav', None, 36, 0.6)]
    n = int(4.5 * SR)
    mix = np.zeros(n)
    for f, det, m, g in parts:
        x = load(os.path.join(V, f))
        x = retune(x, det if det is not None else detect(x), m)
        x = x[onset(x):][:n]
        x = to_rms(x, -18) * g
        mix[:len(x)] += x
    t = np.arange(n) / SR
    sub = np.sin(2 * np.pi * np.cumsum(librosa.midi_to_hz(24) * np.ones(n)) / SR) * 0.25
    mix += sub
    env = np.minimum(1, t / 0.12) * np.exp(-np.maximum(0, t - 0.4) * 0.9)
    y = np.tanh(mix * 3.5 * env)
    # a low-pass that opens fast and closes slowly, one pole, swept
    fc = 250 + 3200 * np.exp(-t * 1.8) * np.minimum(1, t / 0.08)
    out, z = np.zeros(n), 0.0
    a = 1 - np.exp(-2 * np.pi * fc / SR)
    for i in range(n): z += a[i] * (y[i] - z); out[i] = z
    write('braam', to_peak(shape(out, 4.5, 1.8, 0.01), -1), 32000, 56)


def impact():
    # a great drum, the low timpano, the gong and a sub falling away, all at once
    n = int(5 * SR)
    mix = np.zeros(n)
    for f, tune, g in [('VSCO 1 Percussion/drums/bass/bdrum_fff_1.wav', None, 1.0), ('Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum.wav', (29.65, 31), 0.7),
                       ('VSCO 1 Percussion/varMetal/Gong/gong_hit_ff.wav', None, 0.45), ('VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_ff.wav', None, 0.2)]:
        x = load(os.path.join(V, f))
        if tune: x = retune(x, *tune)
        x = to_peak(x[onset(x):][:n], 0) * g
        mix[:len(x)] += x
    t = np.arange(n) / SR
    mix += np.sin(2 * np.pi * np.cumsum(30 + 60 * np.exp(-t * 6)) / SR) * np.exp(-t * 2.2) * 0.8
    write('impact', to_peak(np.tanh(mix * 1.2), -1), 32000, 56)


def rise():
    # a bar long, ending on the downbeat: a cymbal and a gong played backwards, over a cymbal roll swelling
    n = int(BAR * SR)
    mix = np.zeros(n)
    for f, g in [('VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_ff.wav', 0.8), ('VSCO 1 Percussion/varMetal/Gong/gong_hit_ff.wav', 0.6)]:
        x = load(os.path.join(V, f))
        x = to_peak(x[onset(x):][:n], 0)[::-1] * g
        mix[n - len(x):] += x
    t = np.arange(n) / SR
    mix *= (t / BAR) ** 1.5
    mix[-int(0.004 * SR):] *= np.linspace(1, 0, int(0.004 * SR))
    write('rise', to_peak(mix, -1), 44100, 56)


def shepard():
    # strings rising for ever: octave-spaced voices of a bowed tone, each sliding up an octave every four bars and
    # fading in at the bottom and out at the top, so the loop joins itself
    L = 4 * BAR
    n, X = int(L * SR), int(0.25 * SR)
    t = np.arange(n + X) / SR
    out = np.zeros(n + X)
    base, octs = librosa.midi_to_hz(24), 6
    for k in range(-1, octs):
        pos = k + t / L  # octaves above the base, rising
        w = np.where((pos > 0) & (pos < octs), np.sin(np.pi * np.clip(pos, 0, octs) / octs) ** 2, 0)
        for det in (-0.004, 0, 0.005):
            f = base * 2 ** pos * (1 + det)
            ph = 2 * np.pi * np.cumsum(f) / SR
            tone = sum(np.sin(ph * h) / h ** 1.3 for h in range(1, 7))
            out += tone * w / 3
    lp, z = np.zeros(n + X), 0.0
    a = 1 - np.exp(-2 * np.pi * 1800 / SR)
    for i in range(n + X): z += a * (out[i] - z); lp[i] = z
    # the join: the head is crossfaded with what would have come after the tail, so the loop runs into itself
    r = np.linspace(0, 1, X)
    y = lp[:n].copy()
    y[:X] = lp[:X] * r + lp[n:n + X] * (1 - r)
    write('shepard', to_rms(y, -18), 32000, 40)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    pitched(); perc(); choir(); braam(); impact(); rise(); shepard()
