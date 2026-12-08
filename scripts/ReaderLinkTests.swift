import XCTest

final class ReaderLinkTests: XCTestCase {
    @MainActor
    func testAyahLaunchAndResume() throws {
        let reader = XCUIApplication(bundleIdentifier: "com.drusmanbuttar.projectquran")
        let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        // The workflow installs without launching. Do not terminate a starting WebKit
        // process just to create a cold start. Both requests originate outside the app.
        XCTAssertEqual(reader.state, .notRunning)
        for ref in ["2:38", "114:6"] {
            let cold = ref == "2:38"
            if !cold { XCTAssertEqual(reader.state, .runningForeground) }
            let marker = cold ? "PQ_OPEN_FIRST_LINK" : "PQ_OPEN_SECOND_LINK"
            XCTContext.runActivity(named: marker) { _ in NSLog("%@", marker) }
            let accept = system.buttons["Open"].firstMatch
            if accept.waitForExistence(timeout: 35) && accept.isHittable { accept.tap() }
            let active = reader.wait(for: .runningForeground, timeout: 60)
            // A full surah contains hundreds of references. Verify the exact
            // destination control is actually in the visible part of the WebView.
            let link = reader.links["Read ayah " + ref + " in its surah"].firstMatch
            let deadline = Date().addingTimeInterval(120)
            var visible = false
            while active && Date() < deadline {
                if link.exists && link.isHittable { visible = true; break }
                sleep(2)
            }
            let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            shot.name = "Ayah-" + ref.replacingOccurrences(of: ":", with: "-")
            shot.lifetime = .keepAlways
            add(shot)
            XCTAssertTrue(active, "Reader did not foreground for " + ref)
            XCTAssertTrue(visible, "Requested Ayah was not visible for " + ref)
        }
    }
}
