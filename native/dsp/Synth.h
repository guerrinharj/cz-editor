#pragma once
#include "Schema.h"
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace cz {
// Mirrors packages/synthesis/{phase,dsp}. All chip-time tables are prepared
// before playback. Schema.h derives the curves and register ranges from TS.
constexpr double hz = 40000, pi = 3.141592653589793;
struct Env {
    int r[8], l[8], s, e;
};
struct Line {
    int w1, w2, DCAkey, DCWkey;
    Env DCO, DCW, DCA;
};
struct Patch {
    int mode, mod, oct, sign, detOct, detNote, fine, vwave, delay, rate, depth;
    Line lines[2];
    const Line& a() const { return lines[mode == 1]; }
    const Line& b() const { return lines[mode == 3]; }
};

struct Tables {
    float wave[2048], gain[512], filter[256][32];
    double pitch[65536];
    Tables() {
        for (int i = 0; i < 2048; ++i)
            wave[i] = std::floor(2047.5 * (1 - std::cos(2 * pi * i / 2047))) / 2047.5;
        const auto floor = std::exp2(20. / 48);
        for (int i = 0; i < 512; ++i)
            gain[i] = std::max(0., std::exp2(i / 48.) - floor) / (std::exp2(508. / 48) - floor);
        for (int i = 0; i < 65536; ++i)
            pitch[i] = 440 * std::exp2((i / 512. - 69) / 12);
    }
    void prepare(double rate) {
        for (int p = 0; p < 256; ++p) {
            double total = 0;
            for (int i = 0; i < 32; ++i) {
                const double x = i - 16 + p / 256., a = pi * x * std::min(1., rate / hz);
                const double w = .42 + .5 * std::cos(2 * pi * x / 32) + .08 * std::cos(4 * pi * x / 32);
                const double coeff = w * (a == 0 ? 1 : std::sin(a) / a);
                filter[p][i] = coeff;
                total += coeff;
            }
            for (auto& c : filter[p])
                c /= total;
        }
    }
    double pd(int w, double x, int d, int window) const {
        x = std::floor(x * 2048) / 2048;
        const double pivot = (1024 - std::min(1023, d)) / 2048.;
        double phase = x, weight = 1;
        switch (w) {
        case 1:
            phase = x < pivot ? x / (2 * pivot) : .5 + (x - pivot) / (2 - 2 * pivot);
            break;
        case 2: {
            const double half = x < .5 ? 0 : .5;
            phase = half + std::min(1023. / 2048, (x - half) / (2 * pivot));
            break;
        }
        case 3:
            phase = std::min(2047. / 2048, x / (2 * pivot));
            break;
        case 4:
            phase = x < pivot ? x / pivot : (x - pivot) / (1 - pivot);
            break;
        case 5:
            if (x >= .5)
                phase = std::min(2047. / 2048, .5 + (x - .5) / (2 * pivot));
            break;
        default:
            phase = x * (1 + d / 64.);
        }
        if (window >= 6)
            weight = window == 6   ? 1 - x
                     : window == 7 ? 1 - std::abs(2 * x - 1)
                                   : std::min(1., 2 - 2 * x);
        const double sample = wave[int(phase * 2048) & 2047];
        return weight == 1 ? sample - 1 : std::floor(sample * 2047.5 * weight + .0001) / 2047.5 - 1;
    }
};

struct Stage {
    const double *targets, *speeds;
    int index = 0;
    double value = 0, goal = 0, increment = 0, scale = 1;
    bool held = true, waiting = false, done = false;
    void configure(const Env& e) {
        if (waiting && e.s >= 0)
            index = e.s;
        index = std::min(index, e.e);
        goal = targets[index == e.e ? 0 : e.l[index]];
        increment = speeds[e.r[index]] * scale / hz;
        if (waiting && value != goal)
            increment = std::max(increment, std::abs(value - goal) * 200 / hz);
        waiting = waiting && index == e.s && index < e.e;
    }
    void release(const Env& e) {
        held = waiting = false;
        if (e.s >= 0 && index <= e.s) {
            index = e.s + 1;
            configure(e);
        }
    }
    double next(const Env& e) {
        if (done)
            return 0;
        const auto diff = goal - value;
        if (std::abs(diff) > increment)
            value += diff > 0 ? increment : -increment;
        else {
            value = goal;
            if (index == e.e)
                done = true;
            else if (held && index == e.s)
                waiting = true;
            else {
                ++index;
                configure(e);
            }
        }
        return value;
    }
};

struct Lane {
    Stage amp{DCATarget, DCASpeed}, wave{DCWTarget, DCWSpeed}, pitch{DCOTarget, DCOSpeed};
    double position = 0, limit = 1023;
    void update(const Line& l, int note) {
        const auto oct = std::max(0., (note - 36) / 12.);
        amp.scale = std::exp2(oct * ampFollow[l.DCAkey] / 95);
        limit = 1023 * std::exp2(-oct * waveFollow[l.DCWkey] / 128);
        amp.configure(l.DCA);
        wave.configure(l.DCW);
        pitch.configure(l.DCO);
    }
    void release(const Line& l) {
        amp.release(l.DCA);
        wave.release(l.DCW);
        pitch.release(l.DCO);
    }
    double tick(const Tables& tables, const Line& l, double note) {
        const auto gain = tables.gain[int(amp.next(l.DCA))];
        const auto idx = int(std::floor(note * 512 + pitch.next(l.DCO) + .5));
        const auto step = tables.pitch[std::clamp(idx, 0, 65535)] / hz;
        const double ceiling = std::max(0., 1024 - std::floor(step * 8192));
        const int d = int(std::min({ceiling, limit, wave.next(l.DCW)}));
        const int w = position >= 1 && l.w2 ? l.w2 : l.w1;
        const auto y = tables.pd(w, position - int(position), d, std::max(l.w1, l.w2));
        position += step;
        if (position >= 2)
            position -= 2;
        return y * gain;
    }
};
struct Voice {
    Lane a, b;
    int note = -1, noise = 0, clock = 0;
    uint64_t order = 0;
    uint32_t seed = 1;
    bool key = false, released = false;
    double age = 0, lfo = 0, modulation = 0, current = 0, last = 0, tail = 0, fade = 0;
    void update(const Patch& p, bool transition) {
        a.update(p.a(), note);
        b.update(p.b(), note);
        if (transition) {
            tail = last;
            fade = 1;
        }
    }
    void release(const Patch& p) {
        released = true;
        a.release(p.a());
        b.release(p.b());
    }
};

class Synth {
    Tables tables;
    Patch p{};
    Voice voices[8];
    uint64_t serial = 0;
    int previous = -1, cursor = 0, ticks = 0;
    bool pedal = false;
    double bendTarget = 0, bend = 0, detune = 0, octave = 0, rate = 0, targetRate = 0, delay = 0,
           depth = 0;
    double outputRate = 48000, fraction = 0, dc = 0, mix = 0, code = 0, dac = 0;
    std::array<float, 32> history{};
    const double dcAlpha = 1 - std::exp(-2 * pi * 10 / hz), rateSlew = 1 - std::exp(-1 / (hz * .005)),
                 pitchSlew = 1 - std::exp(-1 / (hz * .001));
    int count() const {
        int n = 0;
        for (auto& v : voices)
            n += v.note >= 0;
        return n;
    }
    Voice& oldest() {
        Voice* best = nullptr;
        for (auto& v : voices)
            if (v.note >= 0 &&
                (!best || v.key < best->key || (v.key == best->key && v.order < best->order)))
                best = &v;
        return *best;
    }
    double convert(double dry) {
        if (!loFi && mix == 0)
            return dry;
        mix = std::clamp(mix + (loFi ? .005 : -.005), 0., 1.);
        if (!mix) {
            dac = code = ticks = 0;
            return dry;
        }
        if (!ticks)
            code = std::floor(dry * 10 + .5) / 10;
        ticks = (ticks + 1) % 4;
        dac += .48 * (code - dac);
        if (std::abs(dac) < 1e-12)
            dac = 0;
        return dry + .88 * mix * (dac - dry);
    }
    void tick() {
        rate += (targetRate - rate) * rateSlew;
        bend += (bendTarget - bend) * .025;
        const bool dual = p.mode >= 2;
        const auto slide = glide ? 12 / (glide * hz) : 128;
        double sum = 0;
        for (auto& v : voices) {
            if (v.note < 0)
                continue;
            v.current += std::clamp(v.note - v.current, -slide, slide);
            const auto x = v.lfo;
            const auto lfo = p.vwave == 0   ? 1 - 4 * std::abs(x - .5)
                             : p.vwave == 1 ? 2 * x - 1
                             : p.vwave == 2 ? 1 - 2 * x
                             : x < .5       ? 1.
                                            : -1.;
            v.lfo += rate;
            if (v.lfo >= 1)
                v.lfo -= 1;
            const auto amount = lfo * depth * std::clamp((v.age++ - delay) * 100 / hz, 0., 1.);
            v.modulation += (amount - v.modulation) * pitchSlew;
            if (!amount && std::abs(v.modulation) < 1e-8)
                v.modulation = 0;
            const auto n = v.current + tuning + octave + bend + v.modulation;
            const auto y = v.a.tick(tables, p.a(), n);
            double z = 0;
            if (dual) {
                if (p.mod == 2 && (v.clock -= 5000) <= 0) {
                    v.clock += int(hz);
                    v.seed = v.seed * 1664525u + 1013904223u;
                    v.noise = v.seed >> 31 ? 32 : 0;
                }
                z = v.b.tick(tables, p.b(), n + detune + (p.mod == 2 ? v.noise : 0));
            }
            const auto mixed = dual && p.mod == 1 ? y + y * z : y + z;
            v.last = mixed + (v.tail - mixed) * v.fade;
            sum += v.last;
            v.fade = std::max(0., v.fade - 500 / hz);
            if (v.a.amp.done && (!dual || v.b.amp.done) && !v.fade) {
                v.note = -1;
                v.last = 0;
            }
        }
        cursor = (cursor + 1) & 31;
        dc += dcAlpha * (sum - dc);
        history[cursor] = convert(sum - dc);
    }

  public:
    double tuning = 0, glide = 0;
    bool loFi = false;
    void prepare(double sampleRate) {
        outputRate = sampleRate;
        tables.prepare(outputRate);
        serial = 0;
        panic();
        rate = targetRate;
    }
    void load(const Values& values) {
        auto old = p;
        assign(p, values);
        bool transition = p.mode != old.mode || p.mod != old.mod;
        for (int i = 0; i < 2; ++i) {
            auto& l = p.lines[i];
            transition |= l.w1 != old.lines[i].w1 || l.w2 != old.lines[i].w2;
            for (auto* e : {&l.DCO, &l.DCW, &l.DCA})
                if (e->s >= e->e)
                    e->s = -1;
        }
        detune = (p.sign ? -1 : 1) *
                 (12 * p.detOct + p.detNote + (p.fine ? p.fine + (p.fine - 1) / 15 : 0) / 64.);
        octave = p.oct == 1 ? 12 : p.oct == 2 ? -12 : 0;
        targetRate = rateCurve[p.rate] * 120 / 65536 / hz;
        if (!count())
            rate = targetRate;
        delay = delayCurve[p.delay] / 120 * hz;
        depth = p.depth ? depthCurve[p.depth] / 64 : 0;
        while (count() > (p.mode >= 2 ? 4 : 8))
            oldest() = Voice{};
        for (auto& v : voices)
            if (v.note >= 0)
                v.update(p, transition);
    }
    void on(int note) {
        Voice* slot = nullptr;
        for (auto& v : voices)
            if (v.note == note)
                slot = &v;
        if (!slot && count() < (p.mode >= 2 ? 4 : 8))
            for (auto& v : voices)
                if (v.note < 0) {
                    slot = &v;
                    break;
                }
        auto& v = slot ? *slot : oldest();
        const double last = v.last;
        v = Voice{};
        v.last = last;
        v.current = glide && previous >= 0 ? previous : note;
        v.note = previous = note;
        v.order = ++serial;
        v.seed = 12345 + uint32_t(serial);
        v.key = true;
        if (!p.vwave && delay > 0)
            v.lfo = std::fmod(1.25 - std::fmod(delay * rate, 1.), 1.);
        v.update(p, true);
    }
    void off(int note) {
        for (auto& v : voices)
            if (v.note == note && v.key) {
                v.key = false;
                if (!pedal)
                    v.release(p);
            }
    }
    void sustain(bool down) {
        pedal = down;
        if (!down)
            for (auto& v : voices)
                if (v.note >= 0 && !v.key && !v.released)
                    v.release(p);
    }
    void pitchBend(int value) { bendTarget = (value - 8192) / 4096.; }
    void panic() {
        previous = -1;
        pedal = false;
        bendTarget = bend = 0;
        for (auto& v : voices)
            v = Voice{};
        history.fill(0);
        dac = code = ticks = 0;
        mix = loFi;
        dc = fraction = 0;
    }
    float next() {
        fraction += hz;
        while (fraction >= outputRate) {
            fraction -= outputRate;
            tick();
        }
        const auto& filter = tables.filter[int(256 * fraction / outputRate)];
        double sum = 0;
        for (int j = 0; j < 32; ++j)
            sum += double(history[(cursor - j) & 31]) * filter[j];
        return float(sum * .115);
    }
};
} // namespace cz
