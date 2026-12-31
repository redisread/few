import XCTest
@testable import PaletteNative

final class FewTransportTests: XCTestCase {
    func testAcceptsUnprefixedCookieForLocalHttp() {
        XCTAssertTrue(
            FewTransport.acceptsSessionCookieName(
                "better-auth.session_token",
                isHTTPOnly: true,
                scheme: "http"
            )
        )
    }

    func testAcceptsSecurePrefixedCookieForHttps() {
        XCTAssertTrue(
            FewTransport.acceptsSessionCookieName(
                "__Secure-better-auth.session_token",
                isHTTPOnly: true,
                scheme: "https"
            )
        )
    }

    func testRejectsSecurePrefixedCookieForHttp() {
        XCTAssertFalse(
            FewTransport.acceptsSessionCookieName(
                "__Secure-better-auth.session_token",
                isHTTPOnly: true,
                scheme: "http"
            )
        )
    }

    func testRejectsNonHttpOnlySessionCookie() {
        XCTAssertFalse(
            FewTransport.acceptsSessionCookieName(
                "__Secure-better-auth.session_token",
                isHTTPOnly: false,
                scheme: "https"
            )
        )
    }
}
