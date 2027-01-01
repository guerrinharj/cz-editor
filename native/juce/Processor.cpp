#include "Processor.h"
using namespace juce;

namespace cz {
Processor::Processor()
    : AudioProcessor(BusesProperties().withOutput("Output", AudioChannelSet::stereo(), true)) {
    for (size_t i = 0; i < size; ++i) {
        const auto& s = specs[i];
        auto name = String(s.id)
                        .replace("lines.0.", "L1 ")
                        .replace("lines.1.", "L2 ")
                        .replace(".r.", " Rate ")
                        .replace(".l.", " Level ")
                        .replace(".s", " Sustain")
                        .replace(".e", " End");
        addParameter(params[i] =
                         new AudioParameterInt(ParameterID{s.id, 1}, name, s.min, s.max, s.initial));
    }
    session = new DynamicObject();
    auto* obj = session.getDynamicObject();
    obj->setProperty("schemaVersion", 1);
    obj->setProperty("tone", JSON::parse(initialTone));
    obj->setProperty("mode", "software");
    obj->setProperty("modulation", var(Array<var>{}));
    for (auto& x : wave)
        x = 0;
    for (auto& x : active)
        x = false;
}
double Processor::getTailLengthSeconds() const {
    Patch patch{};
    assign(patch, values());
    auto tail = [](const Env& e) {
        // Bound the first release segment from any possible starting level.
        double seconds = 0, previous = 0;
        const int start = e.s + 1;
        for (int i = start; i <= e.e; ++i) {
            const double goal = i == e.e ? 0 : DCATarget[e.l[i]];
            seconds +=
                (i == start ? std::max(goal, 508 - goal) : std::abs(previous - goal)) / DCASpeed[e.r[i]];
            previous = goal;
        }
        return seconds;
    };
    const auto a = tail(patch.a().DCA);
    return 0.25 + (patch.mode >= 2 ? std::max(a, tail(patch.b().DCA)) : a);
}
bool Processor::isBusesLayoutSupported(const BusesLayout& layout) const {
    const auto out = layout.getMainOutputChannelSet();
    return out == AudioChannelSet::stereo() || out == AudioChannelSet::mono();
}
void Processor::prepareToPlay(double rate, int) {
    sampleRate = rate;
    synth.prepare(rate);
    last = values();
    synth.load(last);
    reset();
}
void Processor::releaseResources() {
    reset();
}
void Processor::reset() {
    silence();
    quarters = 0;
    fifo.finishedRead(fifo.getNumReady());
    cursor = 0;
    for (auto& x : wave)
        x = 0;
}
void Processor::silence() {
    synth.panic();
    for (int i = 0; i < 128; ++i) {
        owners[i] = 0;
        active[i] = false;
    }
    hostBend = 8192;
    uiBend = wrapped = running = false;
    head = -1;
}
void Processor::note(int n, int source, bool down) {
    if (down) {
        if (!owners[n] || (owners[n] & source))
            synth.on(n);
        owners[n] |= source;
    } else if ((owners[n] & source) && !(owners[n] &= ~source))
        synth.off(n);
    active[n] = owners[n] != 0;
}
void Processor::release(int source) {
    for (int n = 0; n < 128; ++n)
        if (owners[n] & source)
            note(n, source, false);
}
void Processor::message(const MidiMessageMetadata& data) {
    // Inspect the short messages directly. Constructing a MidiMessage for a
    // long SysEx packet could allocate inside processBlock.
    if (data.numBytes < 3)
        return;
    const auto* m = data.data;
    const int source = 1 << (m[0] & 15), n = m[1] & 127, v = m[2] & 127;
    switch (m[0] & 240) {
    case 0x80:
        note(n, source, false);
        break;
    case 0x90:
        note(n, source, v != 0);
        break;
    case 0xe0:
        hostBend = n + 128 * v;
        uiBend = false;
        synth.pitchBend(hostBend);
        break;
    case 0xb0:
        if (n == 64)
            synth.sustain(v >= 64);
        if (n == 120)
            silence();
        if (n == 123) {
            synth.sustain(false);
            release(source);
        }
        break;
    }
}
void Processor::enqueue(Event e) {
    auto w = fifo.write(1);
    if (w.blockSize1)
        events[w.startIndex1] = e;
    else
        overflow = true;
}
void Processor::closeUI() {
    finish();
    enqueue({-2, 0});
}
void Processor::step(const Settings& s, double position, bool jumped) {
    const double phase = position * s.division + 1e-9;
    const auto index = int64_t(std::floor(phase));
    const int i = int((index % s.length + s.length) % s.length);
    const auto& current = s.steps[i];
    if (!running || jumped || index != lastStep) {
        if (!running || jumped || !current.tie) {
            release(seqBit);
            if (!current.tie)
                for (int n = 0; n < 128; ++n)
                    if (current.notes[n])
                        note(n, seqBit, true);
        }
        gated = false;
        lastStep = index;
        running = true;
        head = i;
    }
    if (!gated && !s.steps[(i + 1) % s.length].tie && (phase - index) * 100 >= current.gate) {
        release(seqBit);
        gated = true;
    }
}
void Processor::processBlock(AudioBuffer<float>& out, MidiBuffer& midi) {
    ScopedNoDenormals noDenormals;
    const auto generation = editing.load();
    const auto next = values();
    if (!(generation & 1) && editing.load() == generation && last != next) {
        last = next;
        synth.load(next);
    }
    const auto& s = settings.read();
    synth.loFi = s.loFi;
    synth.tuning = s.tuning;
    synth.glide = s.glide;
    const bool drop = overflow.exchange(false);
    {
        auto r = fifo.read(fifo.getNumReady());
        r.forEach([&](int i) {
            const auto e = events[i];
            if (e.note == -2 || drop) {
                release(uiBit);
                if (uiBend)
                    synth.pitchBend(hostBend);
                uiBend = false;
            } else if (e.note == -1) {
                uiBend = e.value != 8192;
                synth.pitchBend(uiBend ? e.value : hostBend);
            } else
                note(e.note, uiBit, e.value != 0);
        });
    }
    if (panic.exchange(false))
        silence();
    auto* playhead = getPlayHead();
    auto pos = playhead ? playhead->getPosition() : Optional<AudioPlayHead::PositionInfo>{};
    const bool sync = pos && pos->getPpqPosition() && pos->getBpm() &&
                      std::isfinite(*pos->getPpqPosition()) && std::abs(*pos->getPpqPosition()) < 1e12 &&
                      *pos->getBpm() > 0 && *pos->getBpm() < 10000;
    const auto tempo = sync ? *pos->getBpm() : double(s.bpm);
    const auto delta = tempo / (60 * sampleRate);
    host = sync;
    bpm = float(tempo);
    const bool play = s.enabled && (!sync || pos->getIsPlaying());
    bool jumped = wrapped || (sync && std::abs(*pos->getPpqPosition() - quarters) > delta * 1.5);
    wrapped = false;
    if (sync)
        quarters = *pos->getPpqPosition();
    if (!play) {
        if (running)
            release(seqBit);
        running = false;
        head = -1;
        if (!sync)
            quarters = 0;
    }
    const auto loop =
        sync && pos->getIsLooping() ? pos->getLoopPoints() : Optional<AudioPlayHead::LoopPoints>{};
    auto event = midi.begin();
    auto w = cursor.load();
    if (!out.getNumSamples() || !out.getNumChannels()) {
        midi.clear();
        return;
    }
    auto* samples = out.getWritePointer(0);
    for (int i = 0; i < out.getNumSamples(); ++i) {
        while (event != midi.end() && (*event).samplePosition <= i)
            message(*event++);
        if (play) {
            step(s, quarters, jumped);
            quarters += delta;
            jumped = false;
            if (loop && loop->ppqEnd > loop->ppqStart && quarters >= loop->ppqEnd &&
                quarters - delta < loop->ppqEnd) {
                quarters += loop->ppqStart - loop->ppqEnd;
                jumped = true;
                wrapped = i + 1 == out.getNumSamples();
            }
        }
        samples[i] = synth.next();
        wave[w++ & 2047].store(samples[i], std::memory_order_relaxed);
    }
    cursor = w;
    for (int c = 1; c < out.getNumChannels(); ++c)
        out.copyFrom(c, 0, out, 0, 0, out.getNumSamples());
    midi.clear();
}
var Processor::activity() {
    Array<var> notes, samples;
    for (int i = 0; i < 128; ++i)
        if (active[i])
            notes.add(i);
    const auto start = cursor.load();
    // Compact scope preview, decimated on the message thread.
    for (unsigned i = 0; i < 2048; i += 4)
        samples.add(roundToInt(wave[(start + i) & 2047].load() * 32768));
    auto* obj = new DynamicObject();
    obj->setProperty("notes", var(notes));
    obj->setProperty("wave", var(samples));
    obj->setProperty("head", head.load());
    obj->setProperty("bpm", bpm.load());
    obj->setProperty("host", host.load());
    return var(obj);
}
} // namespace cz
AudioProcessor* JUCE_CALLTYPE createPluginFilter() {
    return new cz::Processor();
}
