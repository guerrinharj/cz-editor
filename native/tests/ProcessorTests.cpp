#include "Processor.h"
#include <iostream>
#include <juce_gui_extra/juce_gui_extra.h>

using namespace juce;
void check(bool ok, const char* label) {
    if (!ok) {
        std::cerr << label << std::endl;
        std::exit(1);
    }
}
struct Clock final : AudioPlayHead {
    PositionInfo pos;
    Optional<PositionInfo> getPosition() const override { return pos; }
};
void test() {
    auto processor = std::make_unique<cz::Processor>();
    auto& p = *processor;
    p.prepareToPlay(48000, 512);
    AudioBuffer<float> buffer(2, 512);
    MidiBuffer midi;
    auto block = [&]() { p.processBlock(buffer, midi); };
    midi.addEvent(MidiMessage::noteOn(2, 64, 1.f), 135);
    block();
    check(buffer.getMagnitude(0, 135) == 0 && buffer.getMagnitude(135, 377) > .01, "MIDI offsets");
    check(midi.isEmpty(), "No echo");
    check(p.receive("noteOn", JSON::parse(R"({"source":"editor","note":64,"velocity":100})")),
          "editor note");
    p.closeUI();
    block();
    check(p.activity()["notes"].size() == 1, "DAW note survived editor close");
    midi.addEvent(MidiMessage::noteOff(2, 64), 17);
    for (int i = 0; i < 500; ++i)
        block();
    check(buffer.getMagnitude(0, 512) < .00001, "release");
    check(!p.receive("setParameter", JSON::parse(R"({"id":"mode","value":5})")), "invalid range");
    check(!p.receive("sendSysEx", {}), "no hardware route");
    p.getParameters()[0]->setValueNotifyingHost(1.f);
    check(int(p.snapshot()["tone"]["patch"]["mode"]) == 3, "host automation");
    check(p.receive("setParameter", JSON::parse(R"({"id":"lines.1.DCW.l.1","value":53})")), "level");
    check(p.receive("setPerformance", JSON::parse(R"({"glide":180,"reference":442.9,"loFi":true})")),
          "performance");
    MemoryBlock bytes;
    p.getStateInformation(bytes);
    auto second = std::make_unique<cz::Processor>();
    second->setStateInformation(bytes.getData(), int(bytes.getSize()));
    check(second->values() == p.values(), "restored parameters");
    check(JSON::toString(second->snapshot()) == JSON::toString(p.snapshot()), "project round trip");
    second->setStateInformation("{}", 2);
    check(second->values() == p.values(), "rejected invalid session");
    second->getParameters()[0]->setValueNotifyingHost(0);
    check(second->values() != p.values(), "instance isolation");
    auto pattern = JSON::parse(R"({"length":2,"bpm":110,"division":4,"enabled":true,"steps":[]})");
    for (int i = 0; i < 32; ++i)
        pattern["steps"].getArray()->add(
            JSON::parse(i == 0 ? R"({"velocity":100,"notes":[60],"tie":false,"gate":50})"
                               : R"({"velocity":100,"notes":[72],"tie":false,"gate":50})"));
    check(p.receive("setPattern", pattern), "pattern");
    check(p.receive("setLibrary", R"({"schemaVersion":1,"patches":[]})"), "library");
    p.getStateInformation(bytes);
    second->setStateInformation(bytes.getData(), int(bytes.getSize()));
    check(JSON::toString(second->snapshot()) == JSON::toString(p.snapshot()),
          "pattern and library round trip");
    second->prepareToPlay(48000, 512);
    second->processBlock(buffer, midi);
    check(int(second->activity()["notes"][0]) == 60, "sequencer without editor or external clock");
    Clock clock;
    p.setPlayHead(&clock);
    clock.pos.setBpm(120);
    clock.pos.setPpqPosition(0.);
    block();
    check(int(p.activity()["head"]) == -1, "transport stopped");
    clock.pos.setIsPlaying(true);
    block();
    check(int(p.activity()["notes"][0]) == 60, "first step");
    clock.pos.setPpqPosition(.25);
    clock.pos.setBpm(90);
    block();
    check(int(p.activity()["notes"][0]) == 72, "seek");
    clock.pos.setPpqPosition(.375);
    block();
    check(p.activity()["notes"].size() == 0, "gate");
    clock.pos.setPpqPosition(.495);
    clock.pos.setLoopPoints(AudioPlayHead::LoopPoints{0., .5});
    clock.pos.setIsLooping(true);
    block();
    check(int(p.activity()["notes"][0]) == 60, "loop");
    clock.pos.setIsPlaying(false);
    block();
    check(p.activity()["notes"].size() == 0, "transport release");
    p.setPlayHead(nullptr);
    std::cout << "Processor OK" << std::endl;
}

void render() {
    std::string line;
    while (std::getline(std::cin, line)) {
        const auto config = JSON::parse(line);
        auto proc = std::make_unique<cz::Processor>();
        auto& p = *proc;
        const int rate = config["rate"], size = config["size"];
        p.prepareToPlay(rate, size);
        check(p.receive("loadPatch", config["tone"]), "factory tone validation");
        check(JSON::toString(p.snapshot()["tone"]) == JSON::toString(config["tone"]),
              "preserve tone bytes");
        AudioBuffer<float> buffer(2, size);
        MidiBuffer midi;
        for (int start = 0; start < rate; start += size) {
            auto add = [&](int t, MidiMessage event) {
                if (t >= start && t < start + size)
                    midi.addEvent(event, t - start);
            };
            add(13, MidiMessage::noteOn(1, 60, 1.f));
            add(rate / 4, MidiMessage::noteOn(1, 67, 1.f));
            add(rate / 2, MidiMessage::noteOff(1, 60));
            add(3 * rate / 4, MidiMessage::noteOff(1, 67));
            p.processBlock(buffer, midi);
            std::cout.write(reinterpret_cast<const char*>(buffer.getReadPointer(0)),
                            sizeof(float) * std::min(size, rate - start));
        }
    }
}

int main(int argc, char** argv) {
    ScopedJuceInitialiser_GUI init;
    if (argc > 1 && String(argv[1]) == "render") {
        render();
        return 0;
    }
    if (argc == 1) {
        test();
        return 0;
    }
    // Optional on-screen smoke test. Exercise the actual WKWebView provider,
    // including its lazy model, and change a preset across the native bridge.
    auto processor = std::make_unique<cz::Processor>();
    processor->prepareToPlay(48000, 512);
    DocumentWindow window("CZ Editor test", Colours::black, 0);
    window.setContentOwned(processor->createEditor(), true);
    window.centreWithSize(1180, 780);
    window.setVisible(true);
    auto* browser =
        dynamic_cast<WebBrowserComponent*>(window.getContentComponent()->getChildComponent(0));
    check(browser != nullptr, "browser");
    bool finished = false;
    Timer::callAfterDelay(5000, [&] {
        browser->evaluateJavascript(R"js((()=>{
            const button=document.querySelector('[aria-label="Next"]');
            button?.click();
            window.dispatchEvent(new KeyboardEvent("keydown",{key:"a",code:"KeyA"}));
            return JSON.stringify({text:document.body.innerText.slice(0,150),
              model:!!document.querySelector('canvas[data-ready=true]'),
              font:[...document.fonts].some(f=>f.family.includes('Michroma')&&f.status==='loaded'), button:!!button})
        })())js",
                                    [&](auto result) {
                                        if (auto* r = result.getResult()) {
                                            std::cout << r->toString() << std::endl;
                                            auto info = JSON::parse(r->toString());
                                            finished = bool(info["button"]) && bool(info["font"]) &&
                                                       bool(info["model"]);
                                        } else
                                            std::cerr << result.getError()->message << std::endl;
                                    });
    });
    Timer::callAfterDelay(5600, [&] {
        AudioBuffer<float> buffer(2, 512);
        MidiBuffer midi;
        processor->processBlock(buffer, midi);
        check(processor->activity()["notes"].size() == 1 && buffer.getMagnitude(0, 512) > 0,
              "editor played note");
        browser->evaluateJavascript(R"js((()=>{
            window.dispatchEvent(new KeyboardEvent("keyup",{key:"a",code:"KeyA"}));
            document.querySelector('[title="Toggle line"]').click();
        })())js");
    });
    Timer::callAfterDelay(6200, [&] {
        AudioBuffer<float> buffer(2, 512);
        MidiBuffer midi;
        processor->processBlock(buffer, midi);
        check(processor->activity()["notes"].size() == 0, "editor note release");
        check(processor->values()[0] == 1, "editor automation");
        processor->getParameters()[0]->setValueNotifyingHost(0.f);
    });
    Timer::callAfterDelay(6600, [&] {
        browser->evaluateJavascript(
            R"js(document.querySelector('[title="Toggle line"]').getAttribute('aria-pressed'))js",
            [&](auto r) {
                check(r.getResult() && r.getResult()->toString() == "true", "host automation in editor");
                std::cout << "Editor note, preset and automation OK" << std::endl;
            });
    });
    Timer::callAfterDelay(7200, [] { MessageManager::getInstance()->stopDispatchLoop(); });
    MessageManager::getInstance()->runDispatchLoop();
    check(finished && processor->snapshot()["tone"]["id"].toString() != "0", "WebView bridge");
}
