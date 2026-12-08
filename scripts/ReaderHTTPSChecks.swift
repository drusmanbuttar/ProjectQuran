import UIKit
import WebKit
import XCTest

// Hosted by the simulator app. Inject the browsing activity at the public scene
// boundary, never by calling the JavaScript router or setting the location.
final class ReaderHTTPSChecks: XCTestCase {
    @MainActor
    func testBrowsingActivities() async throws {
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = try XCTUnwrap(scene.windows.first(where: { $0.isKeyWindow }))
        let web = try XCTUnwrap(window.rootViewController?.view as? WKWebView)
        for (path, ref) in [("surah/2/#ayah-38", "2:38"), ("surah/114/#ayah-6", "114:6")] {
            let activity = NSUserActivity(activityType: NSUserActivityTypeBrowsingWeb)
            activity.webpageURL = try XCTUnwrap(URL(string: "https://usmanbuttar.com/apps/pockett-quran/" + path))
            scene.delegate?.scene?(scene, continue: activity)
            let probe = """
            (() => {
              const article = document.querySelector('article.arrived[data-ref="\(ref)"]');
              const link = article?.querySelector('.verse-id');
              if (!link || link.textContent.trim() !== '\(ref)' ||
                  !article.querySelector('.arabic')?.textContent.trim()) return false;
              const r = link.getBoundingClientRect();
              return link.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
            })()
            """
            var stableSamples = 0
            let limit = Date().addingTimeInterval(120)
            repeat {
                try await Task.sleep(nanoseconds: 1_000_000_000)
                if let hit = try? await web.evaluateJavaScript(probe) as? Bool, hit {
                    stableSamples += 1
                    if stableSamples == 3 { break }
                } else { stableSamples = 0 }
            } while Date() < limit
            let arrived = stableSamples == 3
            if let image = try? await web.takeSnapshot(configuration: nil) {
                let attachment = XCTAttachment(image: image)
                attachment.name = "HTTPS-" + ref.replacingOccurrences(of: ":", with: "-")
                attachment.lifetime = .keepAlways
                add(attachment)
            }
            XCTAssertTrue(arrived, "Missing or obscured Ayah " + ref)
            if arrived { print("Verified HTTPS browsing activity, visible Ayah and Arabic text for " + ref) }
        }
    }
}
