import Foundation
import Security

enum BridgeError: Error, LocalizedError {
    case invalidRequest, badResponse, unavailable, busy

    var errorDescription: String? {
        switch self {
        case .invalidRequest: return "无法处理本次请求"
        case .badResponse: return "本地服务返回结果无法确认"
        case .unavailable: return "当前设备无法完成此操作"
        case .busy: return "正在处理账号请求"
        }
    }
}

private final class RejectRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

private struct SessionKeychain {
    private let key: [String: Any]
    private let legacyKey: [String: Any]?

    init(origin: String) {
        key = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.jiahongw.palette.nsh.session.\(PaletteConfiguration.namespace)",
            kSecAttrAccount as String: "cookie.\(origin)",
        ]
        legacyKey = origin == "http://localhost:5191" ? [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.jiahongw.palette.nsh.session",
            kSecAttrAccount as String: origin,
        ] : nil
    }

    func read() throws -> String? {
        if let cookie = try readValue(for: key) { return cookie }
        guard let legacyKey, let cookie = try readValue(for: legacyKey) else { return nil }
        try write(cookie)
        try remove(legacyKey)
        return cookie
    }

    private func readValue(for key: [String: Any]) throws -> String? {
        var request = key
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let bytes = result as? Data,
              let cookie = String(data: bytes, encoding: .utf8) else { throw BridgeError.unavailable }
        return cookie
    }

    func write(_ value: String) throws {
        let attributes = [kSecValueData as String: Data(value.utf8)]
        let update = SecItemUpdate(key as CFDictionary, attributes as CFDictionary)
        if update == errSecSuccess { return }
        guard update == errSecItemNotFound else { throw BridgeError.unavailable }
        var entry = key
        entry[kSecValueData as String] = Data(value.utf8)
        entry[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        guard SecItemAdd(entry as CFDictionary, nil) == errSecSuccess else { throw BridgeError.unavailable }
    }

    func remove() throws {
        if let legacyKey { try remove(legacyKey) }
        try remove(key)
    }

    private func remove(_ key: [String: Any]) throws {
        let status = SecItemDelete(key as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw BridgeError.unavailable }
    }
}

@MainActor
final class PaletteTransport {
    private let origin = PaletteConfiguration.origin
    private let baseURL = URL(string: PaletteConfiguration.origin)!
    private let keychain = SessionKeychain(origin: PaletteConfiguration.origin)
    private var changingAccount = false
    private var generation = 0
    private let network: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForResource = 60
        return URLSession(configuration: config, delegate: RejectRedirect(), delegateQueue: nil)
    }()

    func send(_ input: Any?) async throws -> [String: Any] {
        guard let fields = input as? [String: Any],
              let path = fields["path"] as? String,
              let method = fields["method"] as? String,
              let relative = URLComponents(string: path),
              relative.host == nil, relative.scheme == nil, relative.fragment == nil,
              allowed(method, relative.percentEncodedPath),
              let url = URL(string: origin + path),
              url.scheme == baseURL.scheme, url.host == baseURL.host, url.port == baseURL.port
        else { throw BridgeError.invalidRequest }

        let signingIn = relative.path == "/api/auth/sign-in/email"
        let sessionlessAuth = [
            "/api/auth/sign-up/email", "/api/auth/send-verification-email", "/api/auth/request-password-reset"
        ].contains(relative.path)
        let signingOut = relative.path == "/api/auth/sign-out"
        let changesAccount = signingIn || signingOut
        guard !changingAccount else { throw BridgeError.busy }
        if changesAccount {
            changingAccount = true
            generation += 1
        }
        defer { if changesAccount { changingAccount = false } }
        let requestGeneration = generation

        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("no-cache, no-store", forHTTPHeaderField: "Cache-Control")
        if let owner = fields["expectedOwner"] as? String {
            guard owner.range(of: "^[a-zA-Z0-9_-]{1,128}$", options: .regularExpression) != nil else {
                throw BridgeError.invalidRequest
            }
            request.setValue(owner, forHTTPHeaderField: "X-Palette-Expected-Owner")
        }
        if !signingIn, !sessionlessAuth, let cookie = try keychain.read() {
            request.setValue(cookie, forHTTPHeaderField: "Cookie")
        }
        if method != "GET" {
            request.setValue(origin, forHTTPHeaderField: "Origin")
            let type = fields["contentType"] as? String
            guard let input = fields["body"] as? String else { throw BridgeError.invalidRequest }
            if method == "PUT" {
                guard type == "image/jpeg", let bytes = Data(base64Encoded: input),
                      bytes.count <= 8 * 1024 * 1024 else { throw BridgeError.invalidRequest }
                request.httpBody = bytes
                request.timeoutInterval = 60
            } else {
                guard type == "application/json", input.utf8.count <= 32 * 1024 else {
                    throw BridgeError.invalidRequest
                }
                request.httpBody = Data(input.utf8)
                request.timeoutInterval = 15
            }
            request.setValue(type, forHTTPHeaderField: "Content-Type")
        } else {
            request.timeoutInterval = 15
        }

        let (body, raw) = try await network.data(for: request)
        guard requestGeneration == generation, let reply = raw as? HTTPURLResponse,
              reply.statusCode < 300 || reply.statusCode >= 400,
              reply.value(forHTTPHeaderField: "Location") == nil || (200..<300).contains(reply.statusCode),
              body.count <= 8 * 1024 * 1024 else { throw BridgeError.badResponse }

        if (200..<300).contains(reply.statusCode) {
            if signingIn {
                guard let headers = reply.allHeaderFields as? [String: String],
                      let cookie = HTTPCookie.cookies(withResponseHeaderFields: headers, for: url)
                        .first(where: {
                            Self.acceptsSessionCookieName(
                                $0.name,
                                isHTTPOnly: $0.isHTTPOnly,
                                scheme: baseURL.scheme
                            )
                        })
                else { throw BridgeError.badResponse }
                try keychain.write("\(cookie.name)=\(cookie.value)")
            } else if signingOut {
                try keychain.remove()
            }
        }
        var result = body
        if (200..<300).contains(reply.statusCode) {
            if changesAccount || sessionlessAuth || relative.path == "/api/auth/update-user" {
                result = Data()
            } else if relative.path == "/api/auth/get-session" {
                let decoded = try JSONSerialization.jsonObject(with: body, options: .fragmentsAllowed)
                if decoded is NSNull {
                    result = Data("null".utf8)
                } else {
                    guard let envelope = decoded as? [String: Any],
                          let user = envelope["user"] as? [String: Any],
                          let id = user["id"] as? String,
                          let verified = user["emailVerified"] as? Bool else {
                        throw BridgeError.badResponse
                    }
                    result = try JSONSerialization.data(withJSONObject: [
                        "user": ["id": id, "emailVerified": verified],
                    ])
                }
            }
        }
        return [
            "status": reply.statusCode,
            "type": reply.mimeType ?? "application/octet-stream",
            "data": result.base64EncodedString(),
        ]
    }

    nonisolated static func acceptsSessionCookieName(_ name: String, isHTTPOnly: Bool, scheme: String?) -> Bool {
        guard isHTTPOnly else { return false }
        if name == "better-auth.session_token" { return true }
        return scheme?.lowercased() == "https" && name == "__Secure-better-auth.session_token"
    }

    private func allowed(_ method: String, _ path: String) -> Bool {
        switch (method, path) {
        case ("GET", "/api/me"), ("GET", "/api/stats"), ("POST", "/api/auth/update-user"):
            return true
        case ("POST", "/api/auth/sign-in/email"), ("POST", "/api/auth/sign-out"),
             ("POST", "/api/auth/sign-up/email"), ("POST", "/api/auth/send-verification-email"),
             ("POST", "/api/auth/request-password-reset"),
             ("GET", "/api/auth/get-session"), ("GET", "/api/items"),
             ("POST", "/api/bootstrap"), ("POST", "/api/items"), ("POST", "/api/assets"),
             ("GET", "/api/outfits"), ("POST", "/api/outfits"),
             ("GET", "/api/clearances"), ("GET", "/api/trash/batches"),
             ("GET", "/api/scenes"), ("POST", "/api/scenes"):
            return true
        default:
            let parts = path.split(separator: "/")
            if parts.count >= 4, parts[0] == "api", parts[1] == "items",
               UUID(uuidString: String(parts[2])) != nil,
               path == "/" + parts.joined(separator: "/") {
                let action = parts.dropFirst(3).joined(separator: "/")
                return method == "GET" && ["impact", "type-change"].contains(action)
                    || method == "POST" && ["clearance", "clearance/restore", "delete"].contains(action)
            }
            if parts.count == 5, parts[0] == "api", parts[1] == "trash",
               ["item", "outfit", "batch"].contains(String(parts[2])),
               UUID(uuidString: String(parts[3])) != nil,
               path == "/" + parts.joined(separator: "/") {
                return method == "GET" && parts[4] == "preview"
                    || method == "POST" && parts[4] == "restore"
            }
            if parts.count == 3, parts[0] == "api", parts[1] == "items", ["GET", "PATCH"].contains(method),
               path == "/" + parts.joined(separator: "/") {
                return UUID(uuidString: String(parts[2])) != nil
            }
            if parts.count == 4, parts[0] == "api", parts[1] == "outfits",
               UUID(uuidString: String(parts[2])) != nil,
               path == "/" + parts.joined(separator: "/") {
                return method == "POST" && ["favorite", "copy", "delete"].contains(String(parts[3]))
            }
            if parts.count == 3, parts[0] == "api", parts[1] == "outfits",
               method == "GET" || method == "PATCH" {
                return UUID(uuidString: String(parts[2])) != nil
            }
            if parts.count == 4, parts[0] == "api", parts[1] == "assets", parts[3] == "content",
               method == "GET" || method == "PUT" {
                return UUID(uuidString: String(parts[2])) != nil
            }
            return false
        }
    }
}
