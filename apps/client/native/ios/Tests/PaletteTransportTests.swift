import XCTest
@testable import PaletteNative

final class PaletteTransportTests: XCTestCase {
    func testAcceptsUnprefixedCookieForLocalHttp() {
        XCTAssertTrue(
            PaletteTransport.acceptsSessionCookieName(
                "better-auth.session_token",
                isHTTPOnly: true,
                scheme: "http"
            )
        )
    }

    func testAcceptsSecurePrefixedCookieForHttps() {
        XCTAssertTrue(
            PaletteTransport.acceptsSessionCookieName(
                "__Secure-better-auth.session_token",
                isHTTPOnly: true,
                scheme: "https"
            )
        )
    }

    func testRejectsSecurePrefixedCookieForHttp() {
        XCTAssertFalse(
            PaletteTransport.acceptsSessionCookieName(
                "__Secure-better-auth.session_token",
                isHTTPOnly: true,
                scheme: "http"
            )
        )
    }

    func testRejectsNonHttpOnlySessionCookie() {
        XCTAssertFalse(
            PaletteTransport.acceptsSessionCookieName(
                "__Secure-better-auth.session_token",
                isHTTPOnly: false,
                scheme: "https"
            )
        )
    }
}
