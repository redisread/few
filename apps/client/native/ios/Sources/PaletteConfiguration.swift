import Foundation
import CryptoKit

enum PaletteConfiguration {
    #if PALETTE_PRODUCTION
    static let origin = "https://palette.jiahongw.com"
    #else
    static let origin = "http://localhost:5191"
    #endif

    static let namespace: String = {
        SHA256.hash(data: Data(origin.utf8)).map { String(format: "%02x", $0) }.joined()
    }()
}
