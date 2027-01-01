cmake_minimum_required(VERSION 3.24)
project(CZEditor VERSION 1.0.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
include(FetchContent)
FetchContent_Declare(JUCE
    URL https://codeload.github.com/juce-framework/JUCE/tar.gz/refs/tags/8.0.12
    URL_HASH SHA256=dec1a8baee5aaec4502b717a421b850e257ab7e9c2efd03766185ec1957cf102
    DOWNLOAD_EXTRACT_TIMESTAMP TRUE)
FetchContent_MakeAvailable(JUCE)

set(web "${CMAKE_CURRENT_SOURCE_DIR}/../apps/plugin/dist")
file(GLOB assets CONFIGURE_DEPENDS "${web}/assets/*")
# Web-only AudioWorklets have no role in the processor.
list(FILTER assets EXCLUDE REGEX "processor-[^.]+[.]js$")
juce_add_binary_data(EditorAssets SOURCES ${assets} "${web}/index.html"
    "${web}/models/casio_cz101_v2.glb" "${web}/fonts/michroma/OFL.txt")

juce_add_plugin(CZEditor
    COMPANY_NAME "CZ Editor"
    BUNDLE_ID "studio.czeditor.instrument"
    PLUGIN_MANUFACTURER_CODE CzEd
    PLUGIN_CODE CzPd
    IS_SYNTH TRUE NEEDS_MIDI_INPUT TRUE NEEDS_WEB_BROWSER TRUE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    VST3_CATEGORIES Instrument Synth
    FORMATS Standalone VST3 AU
    PRODUCT_NAME "CZ Editor")
target_sources(CZEditor PRIVATE juce/Processor.cpp juce/State.cpp juce/Editor.cpp)
target_include_directories(CZEditor PRIVATE "${web}/../generated" dsp)
target_compile_definitions(CZEditor PUBLIC JUCE_WEB_BROWSER=1 JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0 JUCE_DISPLAY_SPLASH_SCREEN=0)
target_link_libraries(CZEditor PRIVATE EditorAssets juce::juce_audio_utils juce::juce_gui_extra
    PUBLIC juce::juce_recommended_config_flags)

if(APPLE)
    foreach(format IN ITEMS Standalone AU VST3)
        add_custom_command(TARGET CZEditor_${format} POST_BUILD
            COMMAND codesign --force --sign - "$<TARGET_BUNDLE_DIR:CZEditor_${format}>"
            COMMAND codesign --verify --strict "$<TARGET_BUNDLE_DIR:CZEditor_${format}>"
            VERBATIM)
    endforeach()
endif()

enable_testing()
add_executable(CZTests tests/ProcessorTests.cpp)
target_include_directories(CZTests PRIVATE juce dsp "${web}/../generated" "${JUCE_MODULES_DIR}")
target_compile_definitions(CZTests PRIVATE JUCE_GLOBAL_MODULE_SETTINGS_INCLUDED=1)
target_link_libraries(CZTests PRIVATE CZEditor)
add_test(NAME processor COMMAND CZTests)
add_test(NAME reference COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/tests/reference.mjs" $<TARGET_FILE:CZTests>)

option(CZ_HOST_TESTS "Build an independent VST3 and AU test host" OFF)
if(CZ_HOST_TESTS)
    juce_add_console_app(CZHost PRODUCT_NAME "CZ Test Host")
    target_sources(CZHost PRIVATE tests/Host.cpp)
    target_compile_definitions(CZHost PRIVATE JUCE_PLUGINHOST_VST3=1 JUCE_USE_CURL=0 JUCE_WEB_BROWSER=0)
    target_link_libraries(CZHost PRIVATE juce::juce_audio_processors juce::juce_recommended_config_flags)
    add_test(NAME formats COMMAND CZHost "$<TARGET_BUNDLE_DIR:CZEditor_VST3>" "$<TARGET_FILE:CZEditor_AU>")
endif()
