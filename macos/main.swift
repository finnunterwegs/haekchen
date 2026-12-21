// Häkchen für den Mac: Menüleisten-App mit globalem Tastenkürzel für die Schnelleingabe
// und einem Fenster mit der ganzen App. Beides zeigt die Web-App in einem WKWebView an.
import Cocoa
import WebKit
import Carbon.HIToolbox
import ServiceManagement
import UserNotifications

// Adresse der Web-App. Ändern mit: defaults write app.haekchen.mac url "https://…/"
let defaultURL = "https://finnunterwegs.github.io/haekchen/"
var baseURL: URL {
    let s = UserDefaults.standard.string(forKey: "url") ?? defaultURL
    return URL(string: s) ?? URL(string: defaultURL)!
}

struct Shortcut {
    let id: String
    let title: String
    let key: UInt32
    let mods: UInt32
}

let shortcuts: [Shortcut] = [
    Shortcut(id: "ctrl-opt-a", title: "⌃⌥A", key: UInt32(kVK_ANSI_A), mods: UInt32(controlKey | optionKey)),
    Shortcut(id: "opt-cmd-a", title: "⌥⌘A", key: UInt32(kVK_ANSI_A), mods: UInt32(optionKey | cmdKey)),
    Shortcut(id: "ctrl-cmd-a", title: "⌃⌘A", key: UInt32(kVK_ANSI_A), mods: UInt32(controlKey | cmdKey)),
    Shortcut(id: "opt-space", title: "⌥ Leertaste", key: UInt32(kVK_Space), mods: UInt32(optionKey)),
    Shortcut(id: "ctrl-opt-space", title: "⌃⌥ Leertaste", key: UInt32(kVK_Space), mods: UInt32(controlKey | optionKey)),
]

// MARK: - Globales Tastenkürzel (Carbon, braucht keine Bedienungshilfen-Freigabe)

final class HotKey {
    static var action: (() -> Void)?
    private static var installed = false
    private var ref: EventHotKeyRef?

    func register(_ s: Shortcut) -> Bool {
        unregister()
        if !HotKey.installed {
            var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
            InstallEventHandler(GetApplicationEventTarget(), { _, _, _ -> OSStatus in
                DispatchQueue.main.async { HotKey.action?() }
                return noErr
            }, 1, &spec, nil, nil)
            HotKey.installed = true
        }
        let hid = EventHotKeyID(signature: OSType(0x484B_4348), id: 1)
        return RegisterEventHotKey(s.key, s.mods, hid, GetApplicationEventTarget(), 0, &ref) == noErr
    }

    func unregister() {
        if let r = ref { UnregisterEventHotKey(r); ref = nil }
    }
}

// MARK: - Fenster für die Schnelleingabe

final class QuickPanel: NSPanel {
    var onHide: (() -> Void)?
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
    override func cancelOperation(_ sender: Any?) { onHide?() }
    override func performClose(_ sender: Any?) { onHide?() }
}

// Verhindert, dass WKUserContentController die App festhält
final class MessageProxy: NSObject, WKScriptMessageHandler {
    weak var target: AppDelegate?
    init(_ t: AppDelegate) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.onMessage(m.body as? String ?? "")
    }
}

// Abrufe für den Todoist-Import. Im Browser blockiert Todoist manche Anfragen (CORS),
// die App holt sie selbst. Nur Todoist-Adressen, und der Token geht nur an Todoist.
final class NetProxy: NSObject, WKScriptMessageHandlerWithReply, URLSessionTaskDelegate {
    static let shared = NetProxy()
    static let tokenHosts: Set<String> = ["api.todoist.com", "files.todoist.com"]
    static let fileHosts: Set<String> = ["todoist.b-cdn.net", "d1ysz50cxb9zwl.cloudfront.net"]
    lazy var session = URLSession(configuration: .ephemeral, delegate: self, delegateQueue: nil)

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == baseURL.host else { replyHandler(nil, "Nicht erlaubt"); return }
        guard let d = m.body as? [String: Any], let s = d["url"] as? String, let url = URL(string: s), url.scheme == "https",
              let host = url.host, NetProxy.tokenHosts.contains(host) || NetProxy.fileHosts.contains(host) else {
            replyHandler(nil, "Adresse nicht erlaubt"); return
        }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 120)
        if let auth = d["auth"] as? String, !auth.isEmpty, NetProxy.tokenHosts.contains(host) { req.setValue(auth, forHTTPHeaderField: "Authorization") }
        if let body = d["body"] as? String {
            req.httpMethod = "POST"
            req.httpBody = body.data(using: .utf8)
            req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        }
        session.dataTask(with: req) { data, resp, err in
            DispatchQueue.main.async {
                if let err = err { replyHandler(nil, err.localizedDescription); return }
                let data = data ?? Data()
                if data.count > 30_000_000 { replyHandler(nil, "Datei zu groß"); return }
                let h = resp as? HTTPURLResponse
                replyHandler([
                    "status": h?.statusCode ?? 0,
                    "type": h?.value(forHTTPHeaderField: "Content-Type") ?? "",
                    "retryAfter": h?.value(forHTTPHeaderField: "Retry-After") ?? "",
                    "body": data.base64EncodedString(),
                ], nil)
            }
        }.resume()
    }

    // Bei Weiterleitungen (z. B. von files.todoist.com zum CDN) den Token nur an Todoist schicken
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        guard let u = newRequest.url, u.scheme == "https" else { completionHandler(nil); return }
        var r = newRequest
        if !NetProxy.tokenHosts.contains(u.host ?? "") { r.setValue(nil, forHTTPHeaderField: "Authorization") }
        completionHandler(r)
    }
}

// Erinnerungen: Die Web-App schickt die nächsten Termine, macOS zeigt sie als Mitteilung,
// auch wenn Fenster und Pop-up geschlossen sind.
final class Reminders: NSObject, WKScriptMessageHandler, UNUserNotificationCenterDelegate {
    static let shared = Reminders()
    var last = ""
    var onOpen: (() -> Void)?

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == baseURL.host,
              let list = m.body as? [[String: Any]] else { return }
        schedule(list)
    }

    func schedule(_ list: [[String: Any]]) {
        let now = Date()
        var items: [(id: String, date: Date, title: String, body: String)] = []
        for d in list {
            guard let k = d["k"] as? String, let at = (d["at"] as? NSNumber)?.doubleValue, let t = d["t"] as? String else { continue }
            let date = Date(timeIntervalSince1970: at / 1000)
            if date > now { items.append((String(k.prefix(200)), date, String(t.prefix(300)), String((d["b"] as? String ?? "").prefix(300)))) }
            if items.count >= 60 { break }
        }
        let key = items.map { "\($0.id)|\($0.date.timeIntervalSince1970)|\($0.title)|\($0.body)" }.joined(separator: "\n")
        if key == last { return }
        last = key
        let c = UNUserNotificationCenter.current()
        c.requestAuthorization(options: [.alert, .sound]) { ok, _ in
            guard ok else { return }
            c.getPendingNotificationRequests { reqs in
                c.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix("hk.") })
                for it in items {
                    let content = UNMutableNotificationContent()
                    content.title = it.title
                    content.body = it.body
                    content.sound = .default
                    let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: it.date)
                    c.add(UNNotificationRequest(identifier: "hk." + it.id, content: content,
                                                trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)))
                }
            }
        }
    }

    // Auch zeigen, wenn Häkchen gerade vorne ist
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification,
                                withCompletionHandler h: @escaping (UNNotificationPresentationOptions) -> Void) {
        h([.banner, .sound])
    }

    // Klick auf die Mitteilung öffnet das Fenster
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse,
                                withCompletionHandler h: @escaping () -> Void) {
        DispatchQueue.main.async { self.onOpen?() }
        h()
    }
}

// MARK: - App

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    var status: NSStatusItem!
    var panel: QuickPanel!
    var quickView: WKWebView!
    var mainWindow: NSWindow?
    var mainView: WKWebView?
    let hotKey = HotKey()
    var shortcutOK = true
    var quickLoadedAt = Date.distantPast
    var quickFailed = false
    var prevApp: NSRunningApplication?

    func applicationDidFinishLaunching(_ n: Notification) {
        UNUserNotificationCenter.current().delegate = Reminders.shared
        Reminders.shared.onOpen = { [weak self] in self?.showMain() }
        buildMainMenu()
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let b = status.button {
            let img = NSImage(systemSymbolName: "checkmark.circle", accessibilityDescription: "Häkchen")
            img?.isTemplate = true
            b.image = img
        }
        buildPanel()
        HotKey.action = { [weak self] in self?.toggleQuick() }
        applyShortcut()
        rebuildStatusMenu()
        // Beim ersten Start das Fenster zeigen, damit man sich anmelden kann
        if !UserDefaults.standard.bool(forKey: "launchedBefore") {
            UserDefaults.standard.set(true, forKey: "launchedBefore")
            showMain()
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showMain()
        return true
    }

    // MARK: Web-Ansichten

    func makeWebView() -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.applicationNameForUserAgent = "Version/17.0 Safari/605.1.15 HaekchenMac/1.0"
        cfg.userContentController.add(MessageProxy(self), name: "haekchen")
        cfg.userContentController.addScriptMessageHandler(NetProxy.shared, contentWorld: .page, name: "net")
        cfg.userContentController.add(Reminders.shared, name: "rem")
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.navigationDelegate = self
        wv.uiDelegate = self
        if #available(macOS 13.3, *) { wv.isInspectable = true }
        return wv
    }

    func showOffline(_ wv: WKWebView) {
        let html = """
        <html><head><meta name="color-scheme" content="light dark"></head>
        <body style="font:15px -apple-system;color:#888;display:grid;place-items:center;height:90vh;text-align:center;margin:0 24px">
        <div><b style="color:#ff4f00">Häkchen ist gerade nicht erreichbar.</b><br>
        Prüf die Internetverbindung. Beim nächsten Öffnen versucht es die App erneut.</div></body></html>
        """
        wv.loadHTMLString(html, baseURL: nil)
    }

    // MARK: Schnelleingabe

    func buildPanel() {
        let size = NSRect(x: 0, y: 0, width: 620, height: 420)
        panel = QuickPanel(contentRect: size, styleMask: [.borderless, .fullSizeContentView], backing: .buffered, defer: false)
        panel.onHide = { [weak self] in self?.hideQuick() }
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]
        panel.hidesOnDeactivate = false
        panel.isReleasedWhenClosed = false
        panel.delegate = self

        let box = NSView(frame: size)
        box.wantsLayer = true
        box.layer?.cornerRadius = 14
        box.layer?.masksToBounds = true
        box.layer?.borderWidth = 0.5
        box.layer?.borderColor = NSColor.separatorColor.cgColor
        box.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        quickView = makeWebView()
        quickView.frame = box.bounds
        quickView.autoresizingMask = [.width, .height]
        box.addSubview(quickView)
        panel.contentView = box
        loadQuick()
    }

    func loadQuick() {
        var c = URLComponents(url: baseURL.appendingPathComponent("index.html"), resolvingAgainstBaseURL: false)!
        c.queryItems = [URLQueryItem(name: "quick", value: "1")]
        quickFailed = false
        quickLoadedAt = Date()
        quickView.load(URLRequest(url: c.url!))
    }

    func toggleQuick() {
        if panel.isVisible && panel.isKeyWindow { hideQuick() } else { showQuick() }
    }

    func showQuick() {
        // Nach einem Fehler oder nach langer Zeit neu laden, damit Updates der Web-App ankommen
        if quickFailed || Date().timeIntervalSince(quickLoadedAt) > 6 * 3600 { loadQuick() }
        let front = NSWorkspace.shared.frontmostApplication
        if front?.processIdentifier != ProcessInfo.processInfo.processIdentifier { prevApp = front }
        let mouse = NSEvent.mouseLocation
        let screen = NSScreen.screens.first { NSMouseInRect(mouse, $0.frame, false) } ?? NSScreen.main
        if let f = screen?.visibleFrame {
            let s = panel.frame.size
            panel.setFrameOrigin(NSPoint(x: f.midX - s.width / 2, y: f.maxY - s.height - f.height * 0.16))
        }
        NSApp.activate(ignoringOtherApps: true)
        panel.makeKeyAndOrderFront(nil)
        panel.makeFirstResponder(quickView)
        quickView.evaluateJavaScript("window.haekchenQuickShow && window.haekchenQuickShow()", completionHandler: nil)
    }

    func hideQuick() {
        guard panel.isVisible else { return }
        panel.orderOut(nil)
        // Zurück zur App, in der man gerade war
        if mainWindow?.isVisible != true {
            if let p = prevApp, !p.isTerminated { p.activate(options: []) } else { NSApp.hide(nil) }
        }
        prevApp = nil
    }

    func onMessage(_ m: String) {
        switch m {
        case "close": hideQuick()
        case "added": DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.hideQuick() }
        default: break
        }
    }

    func windowDidResignKey(_ n: Notification) {
        // Klick außerhalb schließt das Pop-up
        if (n.object as? NSWindow) === panel, panel.isVisible {
            panel.orderOut(nil)
            prevApp = nil
        }
    }

    // MARK: Hauptfenster

    func showMain() {
        if mainWindow == nil {
            let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 760),
                             styleMask: [.titled, .closable, .miniaturizable, .resizable],
                             backing: .buffered, defer: false)
            w.title = "Häkchen"
            w.minSize = NSSize(width: 420, height: 480)
            w.isReleasedWhenClosed = false
            w.delegate = self
            w.center()
            w.setFrameAutosaveName("HaekchenMain")
            let v = makeWebView()
            w.contentView = v
            v.load(URLRequest(url: baseURL))
            mainWindow = w
            mainView = v
        }
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
        mainWindow?.makeKeyAndOrderFront(nil)
    }

    func windowWillClose(_ n: Notification) {
        // Ohne offenes Fenster lebt Häkchen nur in der Menüleiste
        if (n.object as? NSWindow) === mainWindow { NSApp.setActivationPolicy(.accessory) }
    }

    // MARK: Menüs

    func currentShortcut() -> Shortcut {
        let id = UserDefaults.standard.string(forKey: "shortcut") ?? shortcuts[0].id
        return shortcuts.first { $0.id == id } ?? shortcuts[0]
    }

    func applyShortcut() { shortcutOK = hotKey.register(currentShortcut()) }

    func rebuildStatusMenu() {
        let m = NSMenu()
        let sc = currentShortcut()
        let add = NSMenuItem(title: "Neue Aufgabe …", action: #selector(showQuickAction), keyEquivalent: "")
        add.target = self
        m.addItem(add)
        let open = NSMenuItem(title: "Häkchen öffnen", action: #selector(showMainAction), keyEquivalent: "")
        open.target = self
        m.addItem(open)
        m.addItem(.separator())

        let sub = NSMenu()
        for s in shortcuts {
            let it = NSMenuItem(title: s.title, action: #selector(pickShortcut(_:)), keyEquivalent: "")
            it.target = self
            it.representedObject = s.id
            it.state = s.id == sc.id ? .on : .off
            sub.addItem(it)
        }
        let scItem = NSMenuItem(title: "Tastenkürzel: " + sc.title + (shortcutOK ? "" : " (schon belegt)"), action: nil, keyEquivalent: "")
        scItem.submenu = sub
        m.addItem(scItem)

        if #available(macOS 13.0, *) {
            let it = NSMenuItem(title: "Beim Anmelden öffnen", action: #selector(toggleLoginItem), keyEquivalent: "")
            it.target = self
            it.state = SMAppService.mainApp.status == .enabled ? .on : .off
            m.addItem(it)
        }
        let reload = NSMenuItem(title: "Neu laden", action: #selector(reloadAll), keyEquivalent: "")
        reload.target = self
        m.addItem(reload)
        m.addItem(.separator())
        m.addItem(NSMenuItem(title: "Häkchen beenden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        status.menu = m
    }

    func buildMainMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem()
        main.addItem(appItem)
        let app = NSMenu()
        appItem.submenu = app
        app.addItem(NSMenuItem(title: "Über Häkchen", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: ""))
        app.addItem(.separator())
        app.addItem(NSMenuItem(title: "Häkchen ausblenden", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h"))
        app.addItem(NSMenuItem(title: "Häkchen beenden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))

        let editItem = NSMenuItem()
        main.addItem(editItem)
        let edit = NSMenu(title: "Bearbeiten")
        editItem.submenu = edit
        edit.addItem(NSMenuItem(title: "Widerrufen", action: Selector(("undo:")), keyEquivalent: "z"))
        let redo = NSMenuItem(title: "Wiederholen", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(redo)
        edit.addItem(.separator())
        edit.addItem(NSMenuItem(title: "Ausschneiden", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        edit.addItem(NSMenuItem(title: "Kopieren", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        edit.addItem(NSMenuItem(title: "Einsetzen", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        edit.addItem(NSMenuItem(title: "Alles auswählen", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))

        let viewItem = NSMenuItem()
        main.addItem(viewItem)
        let view = NSMenu(title: "Darstellung")
        viewItem.submenu = view
        let reload = NSMenuItem(title: "Neu laden", action: #selector(reloadAll), keyEquivalent: "r")
        reload.target = self
        view.addItem(reload)

        let winItem = NSMenuItem()
        main.addItem(winItem)
        let win = NSMenu(title: "Fenster")
        winItem.submenu = win
        win.addItem(NSMenuItem(title: "Schließen", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w"))
        win.addItem(NSMenuItem(title: "Im Dock ablegen", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"))

        NSApp.mainMenu = main
        NSApp.windowsMenu = win
    }

    @objc func showQuickAction() { showQuick() }
    @objc func showMainAction() { showMain() }

    @objc func pickShortcut(_ sender: NSMenuItem) {
        UserDefaults.standard.set(sender.representedObject as? String, forKey: "shortcut")
        applyShortcut()
        rebuildStatusMenu()
    }

    @objc func reloadAll() {
        loadQuick()
        mainView?.load(URLRequest(url: baseURL))
    }

    @objc func toggleLoginItem() {
        if #available(macOS 13.0, *) {
            do {
                if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() }
                else { try SMAppService.mainApp.register() }
            } catch {
                let a = NSAlert()
                a.messageText = "Das hat nicht geklappt"
                a.informativeText = "Leg Häkchen in den Ordner „Programme“ und versuch es dann noch einmal.\n\n\(error.localizedDescription)"
                a.runModal()
            }
            rebuildStatusMenu()
        }
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.shouldPerformDownload { decisionHandler(.download); return }
        // Fremde Links im Browser öffnen
        if let u = navigationAction.request.url, ["http", "https"].contains(u.scheme ?? ""),
           u.host != baseURL.host, navigationAction.targetFrame?.isMainFrame ?? true {
            NSWorkspace.shared.open(u)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(navigationResponse.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(webView, error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(webView, error) }

    func failed(_ wv: WKWebView, _ error: Error) {
        let e = error as NSError
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled { return }
        if e.domain == "WebKitErrorDomain" && e.code == 102 { return } // Frame load interrupted (Download)
        if wv === quickView { quickFailed = true }
        showOffline(wv)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === quickView { loadQuick() } else { webView.load(URLRequest(url: baseURL)) }
    }

    // MARK: WKUIDelegate

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = navigationAction.request.url { NSWorkspace.shared.open(u) }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let o = NSOpenPanel()
        o.allowsMultipleSelection = parameters.allowsMultipleSelection
        o.canChooseDirectories = false
        o.begin { r in completionHandler(r == .OK ? o.urls : nil) }
    }

    // MARK: WKDownloadDelegate (Datensicherung herunterladen)

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let p = NSSavePanel()
        p.nameFieldStringValue = suggestedFilename
        p.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        p.begin { r in
            guard r == .OK, let u = p.url else { completionHandler(nil); return }
            try? FileManager.default.removeItem(at: u)
            completionHandler(u)
        }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
