#include <AudioToolbox/AudioToolbox.h>
#include <dlfcn.h>
#include <iostream>
#include <juce_audio_processors/juce_audio_processors.h>

using namespace juce;
void check(bool ok, const String& message) {
    if (!ok) {
        std::cerr << message << std::endl;
        std::exit(1);
    }
}
void vst(const char* path) {
    VST3PluginFormat format;
    OwnedArray<PluginDescription> descriptions;
    format.findAllTypesForFile(descriptions, path);
    check(descriptions.size() == 1, "Expected one VST3 instrument");
    String error;
    auto plugin = format.createInstanceFromDescription(*descriptions[0], 48000, 512, error);
    check(plugin != nullptr, error);
    plugin->setNonRealtime(true);
    plugin->prepareToPlay(48000, 512);
    check(plugin->getParameters().size() >= 127, "VST3 parameter enumeration");
    juce::AudioBuffer<float> buffer(2, 512);
    MidiBuffer midi;
    midi.addEvent(MidiMessage::noteOn(1, 60, 1.f), 32);
    plugin->processBlock(buffer, midi);
    check(buffer.getMagnitude(0, 32) == 0 && buffer.getMagnitude(32, 480) > .01, "VST3 MIDI and render");
    MemoryBlock state;
    plugin->getStateInformation(state);
    check(state.getSize() > 0, "VST3 state");
    plugin->setStateInformation(state.getData(), int(state.getSize()));
    plugin->releaseResources();
    std::cout << "VST3 instrument loaded and rendered" << std::endl;
}
// Register just this bundle in the test process without installing it.
void au(const char* path) {
    auto* library = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    if (!library) {
        std::cerr << dlerror() << std::endl;
        std::exit(1);
    }
    auto factory = reinterpret_cast<AudioComponentFactoryFunction>(dlsym(library, "CZ_EditorAUFactory"));
    check(factory != nullptr, "AU factory");
    AudioComponentDescription desc{kAudioUnitType_MusicDevice, 'CzPd', 'CzEd', 0, 0};
    auto component = AudioComponentRegister(&desc, CFSTR("CZ Editor: CZ Editor"), 65536, factory);
    AudioUnit unit = nullptr;
    check(component && !AudioComponentInstanceNew(component, &unit), "AU instantiate");
    check(!AudioUnitInitialize(unit), "AU initialise");
    check(!MusicDeviceMIDIEvent(unit, 0x90, 60, 100, 32), "AU note");
    struct Stereo {
        UInt32 count;
        ::AudioBuffer buffers[2];
    };
    float left[512]{}, right[512]{};
    Stereo output{2, {{1, sizeof(left), left}, {1, sizeof(right), right}}};
    AudioTimeStamp time{};
    time.mFlags = kAudioTimeStampSampleTimeValid;
    AudioUnitRenderActionFlags flags = 0;
    check(!AudioUnitRender(unit, &flags, &time, 0, 512, reinterpret_cast<AudioBufferList*>(&output)),
          "AU render");
    check(*std::max_element(left, left + 512) > .01f && std::equal(left, left + 512, right), "AU audio");
    AudioUnitUninitialize(unit);
    AudioComponentInstanceDispose(unit);
    std::cout << "AU instrument loaded and rendered" << std::endl;
}
int main(int argc, char** argv) {
    ScopedJuceInitialiser_GUI init;
    check(argc == 3, "Expected VST3 and AU");
    vst(argv[1]);
    au(argv[2]);
}
