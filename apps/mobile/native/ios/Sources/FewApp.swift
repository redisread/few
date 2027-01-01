import NativeShell
import UIKit

@main
final class FewApp: UIResponder, UIApplicationDelegate {}

@MainActor
final class FewScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.overrideUserInterfaceStyle = .light
        window.rootViewController = FewViewController()
        self.window = window
        window.makeKeyAndVisible()
    }
}

@MainActor
final class FewViewController: UIViewController, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    private let transport = FewTransport()
    private var capture: CheckedContinuation<String?, Error>?

    override func viewDidLoad() {
        super.viewDidLoad()
        let app = NshAppView()
        app.appearance = .light
        app.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(app)
        NSLayoutConstraint.activate([
            app.topAnchor.constraint(equalTo: view.topAnchor),
            app.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            app.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            app.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        app.cacheOptions = .init(location: .off, images: .off)
        app.handle("few.config") { _ in
            FewConfiguration.origin
        }
        app.handle("few.http") { [weak self] input in
            guard let self else { throw BridgeError.unavailable }
            return try await self.transport.send(input)
        }
        app.handle("few.photo") { input in
            guard let args = input as? [String: Any], let encoded = args["data"] as? String,
                  encoded.utf8.count <= ((Self.photoInputBytes + 2) / 3) * 4,
                  let turns = args["turns"] as? Int,
                  let aspect = args["aspect"] as? Double, let zoom = args["zoom"] as? Double,
                  let x = args["x"] as? Double, let y = args["y"] as? Double else {
                throw BridgeError.invalidRequest
            }
            let jpeg: String = try await withCheckedThrowingContinuation { continuation in
                Self.photoQueue.async {
                    continuation.resume(with: Result {
                        guard let bytes = Data(base64Encoded: encoded), bytes.count <= Self.photoInputBytes,
                              let image = UIImage(data: bytes) else { throw BridgeError.invalidRequest }
                        return try Self.render(image, turns: turns, aspect: aspect, zoom: zoom, x: x, y: y)
                    })
                }
            }
            return jpeg
        }
        app.handle("few.camera") { [weak self] _ in
            guard let self else { throw BridgeError.unavailable }
            return try await self.takePhoto() as Any? ?? NSNull()
        }
        do {
            guard let bundle = Bundle.main.url(forResource: "bundle", withExtension: "nshc", subdirectory: "ClientBundle")
            else { throw BridgeError.unavailable }
            try app.loadBundle(at: bundle)
        } catch {
            let label = UILabel()
            label.text = "无法启动 Few 客户端"
            label.textAlignment = .center
            label.backgroundColor = .systemBackground
            view = label
        }
    }

    private func takePhoto() async throws -> String? {
        guard capture == nil, UIImagePickerController.isSourceTypeAvailable(.camera) else {
            throw BridgeError.unavailable
        }
        return try await withCheckedThrowingContinuation { continuation in
            capture = continuation
            let picker = UIImagePickerController()
            picker.sourceType = .camera
            picker.delegate = self
            present(picker, animated: true)
        }
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        let completion = capture
        capture = nil
        completion?.resume(returning: nil)
    }

    func imagePickerController(
        _ picker: UIImagePickerController,
        didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
        picker.dismiss(animated: true)
        let completion = capture
        capture = nil
        do {
            guard let image = info[.originalImage] as? UIImage else { throw BridgeError.unavailable }
            completion?.resume(returning: try Self.render(image))
        } catch {
            completion?.resume(throwing: error)
        }
    }

    nonisolated private static let photoQueue = DispatchQueue(label: "Few.photo", qos: .userInitiated)
    nonisolated private static let photoInputBytes = 40 * 1024 * 1024

    nonisolated private static func pixelLength(_ length: CGFloat) -> CGFloat {
        // Recover integral dimensions before flooring genuine fractions.
        max(1, floor(length + length * CGFloat.ulpOfOne * 4))
    }

    nonisolated private static func render(
        _ image: UIImage, turns: Int = 0, aspect: Double = 0, zoom: Double = 1,
        x: Double = 50, y: Double = 50
    ) throws -> String {
        guard (0...3).contains(turns), [0, 1, 0.75, 4.0 / 3].contains(aspect),
              (1...3).contains(zoom), (0...100).contains(x), (0...100).contains(y),
              image.size.width >= 1, image.size.height >= 1 else {
            throw BridgeError.invalidRequest
        }
        let odd = turns % 2 != 0
        let width = odd ? image.size.height : image.size.width
        let height = odd ? image.size.width : image.size.height
        let cropWidth = (aspect == 0 ? width : min(width, height * aspect)) / zoom
        let cropHeight = (aspect == 0 ? height : min(height, width / aspect)) / zoom
        let left = (width - cropWidth) * x / 100
        let top = (height - cropHeight) * y / 100
        let scale = min(1, 2048 / max(cropWidth, cropHeight), sqrt(4_000_000 / (cropWidth * cropHeight)))
        let output = CGSize(width: pixelLength(cropWidth * scale), height: pixelLength(cropHeight * scale))
        let hasAlpha: Bool = {
            guard let alphaInfo = image.cgImage?.alphaInfo else { return false }
            return alphaInfo == .first || alphaInfo == .last || alphaInfo == .premultipliedFirst || alphaInfo == .premultipliedLast
        }()
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = !hasAlpha
        let renderer = UIGraphicsImageRenderer(size: output, format: format)
        let draw: (UIGraphicsImageRendererContext) -> Void = { renderer in
            if !hasAlpha {
                UIColor.white.setFill()
                renderer.fill(CGRect(origin: .zero, size: output))
            }
            let context = renderer.cgContext
            context.scaleBy(x: output.width / cropWidth, y: output.height / cropHeight)
            context.translateBy(x: width / 2 - left, y: height / 2 - top)
            context.rotate(by: CGFloat(turns) * .pi / 2)
            let size = image.size
            image.draw(in: CGRect(x: -size.width / 2, y: -size.height / 2, width: size.width, height: size.height))
        }
        let encoded = hasAlpha ? renderer.pngData(actions: draw) : renderer.jpegData(withCompressionQuality: 0.88, actions: draw)
        guard encoded.count <= 8 * 1024 * 1024 else { throw BridgeError.badResponse }
        return encoded.base64EncodedString()
    }
}
