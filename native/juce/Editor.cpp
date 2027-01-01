#include "BinaryData.h"
#include "Processor.h"
#include <juce_gui_extra/juce_gui_extra.h>
using namespace juce;

namespace cz {
namespace {
using Browser = WebBrowserComponent;
std::optional<Browser::Resource> resource(const String& url) {
    const auto path = url == "/" ? String("/index.html") : url;
    const auto file = path.fromLastOccurrenceOf("/", false, false);
    for (int i = 0; i < BinaryData::namedResourceListSize; ++i) {
        if (file != BinaryData::originalFilenames[i])
            continue;
        int size = 0;
        auto* data = reinterpret_cast<const std::byte*>(
            BinaryData::getNamedResource(BinaryData::namedResourceList[i], size));
        const String mime = file.endsWith(".html")  ? "text/html"
                            : file.endsWith(".js")  ? "text/javascript"
                            : file.endsWith(".css") ? "text/css"
                            : file.endsWith(".glb") ? "model/gltf-binary"
                            : file.endsWith(".ttf") ? "font/ttf"
                                                    : "text/plain";
        return Browser::Resource{{data, data + size}, mime};
    }
    return {};
}
class LocalBrowser final : public Browser {
  public:
    using Browser::Browser;
    bool pageAboutToLoad(const String& url) override {
        return url.startsWith(getResourceProviderRoot()) || url == "about:blank";
    }
};
class Editor final : public AudioProcessorEditor, private Timer {
    Processor& processor;
    std::unique_ptr<FileChooser> chooser;
    Values displayed{};
    unsigned revision = 0;
    bool ready = false;
    LocalBrowser browser;
    void emit(const String& type, const var& body, const var& request = {}) {
        auto* msg = new DynamicObject();
        msg->setProperty("version", 1);
        msg->setProperty("type", type);
        msg->setProperty("payload", body);
        if (request.isString())
            msg->setProperty("requestId", request);
        browser.emitEventIfBrowserIsVisible("cz", var(msg));
    }
    void restore(const var& id = {}) {
        revision = processor.restored.load();
        displayed = processor.values();
        emit("stateRestored", processor.snapshot(), id);
        ready = true;
    }
    void error(const var& id) {
        auto* obj = new DynamicObject();
        obj->setProperty("code", "invalid");
        obj->setProperty("message", "Unsupported or invalid plugin command");
        emit("error", var(obj), id);
    }
    bool save(const var& p) {
        if (chooser || !p["name"].isString())
            return false;
        auto name =
            File::createLegalFileName(p["name"].toString()).fromLastOccurrenceOf("/", false, false);
        auto data = p["data"];
        MemoryBlock bytes;
        if (name.endsWith(".json") && data.isString()) {
            const auto s = data.toString();
            bytes.append(s.toRawUTF8(), s.getNumBytesAsUTF8());
        } else if (name.endsWith(".syx") && data.isArray() && data.size() < 1024) {
            for (const auto& x : *data.getArray()) {
                if (!(x.isInt() || x.isInt64()) || int(x) < 0 || int(x) > 255)
                    return false;
                const auto b = uint8(int(x));
                bytes.append(&b, 1);
            }
        } else
            return false;
        chooser = std::make_unique<FileChooser>(
            "Export", File::getSpecialLocation(File::userDocumentsDirectory).getChildFile(name),
            name.endsWith(".json") ? "*.json" : "*.syx");
        chooser->launchAsync(FileBrowserComponent::saveMode | FileBrowserComponent::canSelectFiles |
                                 FileBrowserComponent::warnAboutOverwriting,
                             [this, bytes](const FileChooser& c) {
                                 const auto f = c.getResult();
                                 if (f != File{} && !f.replaceWithData(bytes.getData(), bytes.getSize()))
                                     error({});
                                 chooser.reset();
                             });
        return true;
    }
    void receive(const var& msg) {
        const auto& id = msg["requestId"];
        const auto type = msg["type"].toString();
        const auto& p = msg["payload"];
        if (!(msg["version"].isInt() || msg["version"].isInt64()) || int64(msg["version"]) != 1 ||
            (id.isString() && id.toString().length() > 128))
            return error({});
        if (type == "requestState") {
            processor.closeUI();
            return restore(id);
        }
        if (!ready)
            return error(id);
        if (type == "saveFile") {
            if (!save(p))
                error(id);
            return;
        }
        if (!processor.receive(type, p)) {
            error(id);
            return;
        }
        if (type == "loadPatch")
            displayed = processor.values();
        // Acknowledge only the lanes changed here. Concurrent automation on
        // other lanes still reaches the editor on the next poll.
        if (type == "setParameters")
            for (const auto& change : *p.getArray())
                for (size_t i = 0; i < displayed.size(); ++i)
                    if (change["id"].toString() == specs[i].id)
                        displayed[i] = change["value"];
    }
    void timerCallback() override {
        if (!ready || !browser.isShowing())
            return;
        if (revision != processor.restored.load())
            restore();
        const auto v = processor.values();
        if (v != displayed) {
            Array<var> changes;
            for (size_t i = 0; i < v.size(); ++i)
                if (v[i] != displayed[i]) {
                    auto* entry = new DynamicObject();
                    entry->setProperty("id", specs[i].id);
                    entry->setProperty("value", v[i]);
                    changes.add(var(entry));
                }
            displayed = v;
            emit("parametersChanged", var(changes));
        }
        emit("activity", processor.activity());
    }

  public:
    explicit Editor(Processor& p)
        : AudioProcessorEditor(p), processor(p),
          browser(Browser::Options{}
                      .withNativeIntegrationEnabled()
                      .withKeepPageLoadedWhenBrowserIsHidden()
                      .withResourceProvider(resource)
                      .withEventListener("cz", [this](var msg) { receive(msg); })) {
        addAndMakeVisible(browser);
        setResizable(true, true);
        setResizeLimits(760, 560, 2560, 1600);
        setSize(1180, 780);
        browser.goToURL(Browser::getResourceProviderRoot());
        startTimerHz(25);
    }
    ~Editor() override {
        stopTimer();
        processor.closeUI();
    }
    void resized() override { browser.setBounds(getLocalBounds()); }
};
} // namespace
AudioProcessorEditor* Processor::createEditor() {
    return new Editor(*this);
}
} // namespace cz
