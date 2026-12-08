import XCTest

final class ReaderLinkTests: XCTestCase {
    @MainActor
    func testAyahLaunchAndResume() throws {
        let reader = XCUIApplication(bundleIdentifier: "com.drusmanbuttar.projectquran")
        let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        reader.launch()
        XCTAssertTrue(reader.wait(for: .runningForeground, timeout: 60))
        reader.terminate()
        for ref in ["2:38", "114:6"] {
            let path = ref.replacingOccurrences(of: ":", with: "/")
            if ref == "2:38" {
                reader.open(try XCTUnwrap(URL(string: "pocketquran://ayah/" + path)))
            } else {
                // A second XCUIApplication.open may relaunch the reader. Deliver a real OS intent instead.
                XCTContext.runActivity(named: "PQ_OPEN_SECOND_LINK") { _ in
                    NSLog("PQ_OPEN_SECOND_LINK")
                }
            }
            let accept = system.buttons["Open"].firstMatch
            if accept.waitForExistence(timeout: 25) && accept.isHittable { accept.tap() }
            let active = reader.wait(for: .runningForeground, timeout: 40)
            let match = reader.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ OR value CONTAINS %@", ref, ref)).firstMatch
            let visible = active && match.waitForExistence(timeout: 90)
            sleep(2)
            let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            shot.name = "Ayah-" + ref.replacingOccurrences(of: ":", with: "-")
            shot.lifetime = .keepAlways
            add(shot)
            XCTAssertTrue(active, "Reader did not foreground for " + ref)
            XCTAssertTrue(visible, "Requested Ayah was not present for " + ref)
        }
    }
}
