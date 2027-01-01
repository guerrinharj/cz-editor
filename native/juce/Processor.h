#pragma once
#include "Synth.h"
#include <bitset>
#include <juce_audio_processors/juce_audio_processors.h>

namespace cz {
struct Settings {
    struct Step {
        std::bitset<128> notes;
        bool tie = false;
        int gate = 75;
    };
    Step steps[32];
    int length = 16, division = 4, bpm = 110;
    bool enabled = false, loFi = false;
    double tuning = 0, glide = 0;
};

// Single writer (session lock), single audio reader. The spare index and
// pending bit change together. Neither side ever touches the other's slot.
class Mailbox {
    Settings slots[3];
    int back = 2, front = 0;
    std::atomic<int> spare{1};

  public:
    void post(const Settings& s) {
        slots[back] = s;
        back = spare.exchange(back | 4) & 3;
    }
    const Settings& read() {
        if (spare.load() & 4)
            front = spare.exchange(front) & 3;
        return slots[front];
    }
};

class Processor final : public juce::AudioProcessor {
  public:
    Processor();
    const juce::String getName() const override { return "CZ Editor"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override;
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    void prepareToPlay(double, int) override;
    void releaseResources() override;
    void reset() override;
    bool isBusesLayoutSupported(const BusesLayout&) const override;
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    void getStateInformation(juce::MemoryBlock&) override;
    void setStateInformation(const void*, int) override;

    juce::var snapshot();
    juce::var activity();
    Values values() const;
    bool receive(const juce::String&, const juce::var&);
    void closeUI();
    std::atomic<unsigned> restored{0};

  private:
    static constexpr size_t size = std::size(specs);
    std::array<juce::AudioParameterInt*, size> params{};
    std::bitset<size> gestures;
    bool dragging = false;
    void finish();
    void apply(const Values&, bool notify, const std::bitset<size>* changed = nullptr);
    juce::CriticalSection stateLock;
    juce::var session;
    Mailbox settings;
    std::atomic<unsigned> editing{0};
    Values last{};
    Synth synth;
    static constexpr int uiBit = 1 << 16, seqBit = 1 << 17;
    int owners[128]{};
    struct Event {
        int note, value;
    };
    juce::AbstractFifo fifo{256};
    Event events[256]{};
    std::atomic<bool> overflow{false}, panic{false};
    void enqueue(Event);
    void note(int, int, bool);
    void release(int);
    void message(const juce::MidiMessageMetadata&);
    void silence();
    void step(const Settings&, double, bool);
    double quarters = 0, sampleRate = 48000;
    int64_t lastStep = -1;
    bool wrapped = false, running = false, gated = false, uiBend = false;
    int hostBend = 8192;
    std::atomic<int> head{-1};
    std::atomic<float> bpm{110};
    std::atomic<bool> host{false};
    std::array<std::atomic<bool>, 128> active{};
    std::array<std::atomic<float>, 2048> wave{};
    std::atomic<unsigned> cursor{0};
};
} // namespace cz
