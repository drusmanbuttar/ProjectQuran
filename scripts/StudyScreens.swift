import UIKit
import WebKit
import XCTest

// Installed on isolated simulators only. Drive actual routes and controls.
// simctl saves the full display when each view is ready.
final class StudyScreens: XCTestCase {
    @MainActor
    func testStudyScreens() async throws {
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = try XCTUnwrap(scene.windows.first(where: { $0.isKeyWindow }))
        let web = try XCTUnwrap(window.rootViewController?.view as? WKWebView)
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        func waitFor(_ expr: String) async throws {
            for _ in 0..<100 {
                if let ok = try? await web.evaluateJavaScript("!!(" + expr + ")") as? Bool, ok { return }
                try await Task.sleep(nanoseconds: 500_000_000)
            }
            throw NSError(domain: "Study screen failed to load", code: 1, userInfo: [NSLocalizedDescriptionKey:expr])
        }
        func capture(_ name: String, _ expr: String) async throws {
            try await waitFor(expr)
            try await Task.sleep(nanoseconds: 2_000_000_000)
            let flag = dir.appendingPathComponent("capture-" + name)
            try Data().write(to: flag)
            for _ in 0..<60 {
                if !FileManager.default.fileExists(atPath: flag.path) { return }
                try await Task.sleep(nanoseconds: 500_000_000)
            }
            throw NSError(domain:"Screenshot timeout", code:2)
        }
        try await waitFor("document.querySelector('nav a')")
        let hasTip = try await web.evaluateJavaScript("!!document.querySelector('#open-tip,#tip-dialog,[data-tip-buy]') || !!window.Capacitor?.isPluginAvailable?.('QuranTip')")
        XCTAssertEqual(hasTip as? Bool, false, "Unexpected payment UI or native plugin")
        _ = try await web.evaluateJavaScript("location.hash='#reader?surah=1&ayah=1:2'")
        try await waitFor("document.querySelector('#reading-script')?.value==='indopak' && document.querySelector('#language')?.value==='both'")
        try await waitFor("document.querySelector('[data-edition=en]')?.value==='english-rwwad' && document.querySelector('[data-edition=ur]')?.value==='urdu-luqman'")
        try await waitFor("getComputedStyle(document.querySelector('.verse .arabic')).fontFamily.includes('Pocket Quran Indo-Pak')")
        try await capture("01-reader", "document.querySelector('[data-ref=\"1:2\"] .arabic')")
        _ = try await web.evaluateJavaScript("document.querySelector('[data-ref=\"1:2\"] .ayah-study summary').click()")
        try await waitFor("document.querySelector('.word-card summary')")
        _ = try await web.evaluateJavaScript("document.querySelector('.word-card summary').click(); document.querySelector('.ayah-study').scrollIntoView({block:'center'})")
        try await capture("02-morphology","document.querySelector('.word-card[open]')")
        _ = try await web.evaluateJavaScript("location.hash='#roots?root=علم'")
        try await capture("03-dictionary","document.querySelector('.lex-examples')")
        _ = try await web.evaluateJavaScript("location.hash='#tafsir?ayah=1:2'")
        try await capture("04-tafsir","document.querySelectorAll('.tafsir-text').length===2")
        _ = try await web.evaluateJavaScript("location.hash='#reader?surah=1&ayah=1:2'")
        try await waitFor("document.querySelector('#compare-translations')")
        _ = try await web.evaluateJavaScript("document.querySelector('#compare-translations').click()")
        try await waitFor("document.querySelectorAll('[data-ref=\"1:2\"] .translation').length===4")
        _ = try await web.evaluateJavaScript("const layout=document.querySelector('#layout'); layout.value='columns'; layout.dispatchEvent(new Event('change',{bubbles:true})); const sel=document.querySelector('#reading-script'); sel.value='indopak'; sel.dispatchEvent(new Event('change',{bubbles:true}))")
        try await capture("05-comparison","document.querySelector('#reading-script').value==='indopak' && document.querySelectorAll('[data-ref=\"1:2\"] .translation').length===4")
        _ = try await web.evaluateJavaScript("location.hash='#graph'")
        try await capture("06-graph","document.querySelectorAll('.kgitem').length===6 && document.querySelectorAll('.kgmap path').length===6")
    }
}
