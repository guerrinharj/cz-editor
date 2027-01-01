#include "Processor.h"
using namespace juce;

namespace cz {
namespace {
bool number(const var& x, double min, double max) {
    return (x.isInt() || x.isInt64() || x.isDouble()) && double(x) >= min && double(x) <= max;
}
bool integer(const var& x, int min, int max) {
    return number(x, min, max) && double(x) == std::floor(double(x));
}
bool array(const var& x, int n) {
    return x.isArray() && x.size() == n;
}
bool text(const var& x, int max) {
    return x.isString() && x.toString().length() <= max;
}
bool validSettings(const var& state, Settings& s) {
    const auto& perf = state["performance"];
    if (!perf.isVoid()) {
        if (!perf["loFi"].isBool() || !integer(perf["glide"], 0, 2000) ||
            !number(perf["reference"], 420, 460))
            return false;
        s.loFi = perf["loFi"];
        s.glide = double(perf["glide"]) / 1000;
        s.tuning = 12 * std::log2(double(perf["reference"]) / 440);
    }
    const auto& pattern = state["pattern"];
    if (pattern.isVoid())
        return true;
    if (!integer(pattern["bpm"], 30, 240) || !integer(pattern["division"], 1, 8) ||
        !integer(pattern["length"], 1, 32) || !pattern["enabled"].isBool() ||
        !array(pattern["steps"], 32))
        return false;
    s.enabled = pattern["enabled"];
    s.bpm = pattern["bpm"];
    s.division = pattern["division"];
    if (s.division == 5 || s.division == 7)
        return false;
    s.length = pattern["length"];
    for (int i = 0; i < 32; ++i) {
        const auto& step = pattern["steps"][i];
        auto& dst = s.steps[i];
        if (!integer(step["velocity"], 1, 127) || !integer(step["gate"], 5, 100) ||
            !step["tie"].isBool() || !step["notes"].isArray() || step["notes"].size() > 128)
            return false;
        dst.gate = step["gate"];
        dst.tie = step["tie"];
        for (const auto& n : *step["notes"].getArray()) {
            if (!integer(n, 0, 127))
                return false;
            dst.notes.set(int(n));
        }
    }
    return true;
}
bool validLibrary(const var& library) {
    if (!text(library, 4000000))
        return false;
    const auto bank = JSON::parse(library.toString());
    return integer(bank["schemaVersion"], 1, 1) && bank["patches"].isArray();
}
// Navigate only generated paths. A JUCE var copy shares its underlying object/array.
bool transfer(var tone, Values& values, bool write) {
    const auto& base = tone["base"];
    if (!base.isVoid()) {
        if (!array(base, 128))
            return false;
        for (const auto& byte : *base.getArray())
            if (!integer(byte, 0, 255))
                return false;
    }
    if (!text(tone["id"], 512) || tone["id"].toString().trim().isEmpty() || !text(tone["name"], 1024) ||
        !tone["favorite"].isBool() ||
        std::none_of(std::begin(categories), std::end(categories),
                     [&](auto c) { return tone["category"].toString() == c; }))
        return false;
    const auto& lines = tone["patch"]["lines"];
    if (!array(lines, 2))
        return false;
    for (const auto& line : *lines.getArray())
        for (const auto* kind : {"DCO", "DCW", "DCA"}) {
            const auto& env = line[kind];
            if (!array(env["r"], 8) || !array(env["l"], 8))
                return false;
        }
    for (size_t i = 0; i < values.size(); ++i) {
        const auto& spec = specs[i];
        auto path = StringArray::fromTokens(spec.id, ".", "");
        var node = tone["patch"];
        for (int j = 0; j < path.size(); ++j) {
            const auto key = path[j];
            const bool put = write && j == path.size() - 1;
            if (node.isArray()) {
                const int index = key.getIntValue();
                if (index >= node.size())
                    return false;
                if (put)
                    node.getArray()->set(index, values[i]);
                node = var(node[index]);
            } else {
                if (!node.isObject())
                    return false;
                if (put)
                    node.getDynamicObject()->setProperty(key, values[i]);
                node = var(node[Identifier(key)]);
            }
        }
        if (!integer(node, spec.min, spec.max))
            return false;
        values[i] = node;
        if (String(spec.id).endsWith(".s") && values[i] >= values[i - 1])
            return false;
    }
    return true;
}
} // namespace
Values Processor::values() const {
    Values result;
    for (size_t i = 0; i < size; ++i) {
        result[i] = params[i]->get();
        // Sustain follows End in the registry. Independent automation lanes
        // may briefly move End before Sustain, which means no sustain.
        if (specs[i].min == -1 && result[i] >= result[i - 1])
            result[i] = -1;
    }
    return result;
}
var Processor::snapshot() {
    const ScopedLock lock(stateLock);
    auto state = session.clone();
    auto v = values();
    transfer(state["tone"], v, true);
    return state;
}
void Processor::getStateInformation(MemoryBlock& data) {
    const auto json = JSON::toString(snapshot(), true);
    data.replaceAll(json.toRawUTF8(), json.getNumBytesAsUTF8());
}
void Processor::setStateInformation(const void* data, int bytes) {
    if (!data || bytes <= 0 || bytes > 10000000)
        return;
    auto state = JSON::parse(String::fromUTF8(static_cast<const char*>(data), bytes));
    Settings s;
    Values v;
    if (!integer(state["schemaVersion"], 1, 1) || state["mode"].toString() != "software" ||
        !array(state["modulation"], 0) || !transfer(state["tone"], v, false) ||
        !validSettings(state, s) || (!state["library"].isVoid() && !validLibrary(state["library"])))
        return;
    const ScopedLock lock(stateLock);
    session = state;
    apply(v, false);
    settings.post(s);
    panic = true;
    ++restored;
}
void Processor::finish() {
    for (size_t i = 0; i < size; ++i)
        if (gestures[i])
            params[i]->endChangeGesture();
    gestures.reset();
    dragging = false;
}
void Processor::apply(const Values& v, bool notify, const std::bitset<size>* changed) {
    ++editing;
    for (size_t i = 0; i < size; ++i) {
        auto& param = *params[i];
        if ((changed && !(*changed)[i]) || v[i] == param.get())
            continue;
        const float normalized = param.convertTo0to1(float(v[i]));
        if (!notify)
            static_cast<AudioProcessorParameter&>(param).setValue(normalized);
        else {
            if (!gestures[i])
                param.beginChangeGesture();
            gestures.set(i);
            param.setValueNotifyingHost(normalized);
        }
    }
    ++editing;
    if (notify && !dragging)
        finish();
}
bool Processor::receive(const String& type, const var& p) {
    if (type == "beginGesture") {
        finish();
        dragging = true;
        return true;
    }
    if (type == "endGesture") {
        finish();
        return true;
    }
    if (type == "panic") {
        panic = true;
        return true;
    }
    if (type == "noteOn" || type == "noteOff") {
        if (!integer(p["note"], 0, 127) || p["source"].toString() != "editor" ||
            (type == "noteOn" && !integer(p["velocity"], 1, 127)))
            return false;
        enqueue({int(p["note"]), type == "noteOn"});
        return true;
    }
    if (type == "pitchBend" && integer(p, 0, 16383)) {
        enqueue({-1, int(p)});
        return true;
    }
    const ScopedLock lock(stateLock);
    if (type == "setParameters" || type == "setParameter") {
        auto v = values();
        std::bitset<size> changed;
        auto changes = type == "setParameters" ? p : var(Array<var>{p});
        if (!changes.isArray() || changes.size() > int(size))
            return false;
        for (const auto& change : *changes.getArray()) {
            const auto id = change["id"].toString();
            size_t i = 0;
            while (i < size && id != specs[i].id)
                ++i;
            if (i == size || !integer(change["value"], specs[i].min, specs[i].max))
                return false;
            v[i] = change["value"];
            changed.set(i);
        }
        apply(v, true, &changed);
        return true;
    }
    if (type == "loadPatch") {
        Values v;
        if (!transfer(p, v, false))
            return false;
        session.getDynamicObject()->setProperty("tone", p.clone());
        apply(v, true);
    } else if (type == "setPattern" || type == "setPerformance") {
        auto next = session.clone();
        next.getDynamicObject()->setProperty(type == "setPattern" ? "pattern" : "performance", p);
        Settings s;
        if (!validSettings(next, s))
            return false;
        session = next;
        settings.post(s);
    } else if (type == "setLibrary" && validLibrary(p))
        session.getDynamicObject()->setProperty("library", p);
    else
        return false;
    updateHostDisplay(ChangeDetails{}.withNonParameterStateChanged(true));
    return true;
}
} // namespace cz
