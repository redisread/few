import NativeShell
import UIKit

@main
final class PaletteApp: UIResponder, UIApplicationDelegate {}

@MainActor
final class PaletteScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = PaletteViewController()
        self.window = window
        window.makeKeyAndVisible()
    }
}

@MainActor
final class PaletteViewController: UIViewController, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    private let transport = PaletteTransport()
    private var capture: CheckedContinuation<String?, Error>?

    override func viewDidLoad() {
        super.viewDidLoad()
        let app = NshAppView()
        app.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(app)
        NSLayoutConstraint.activate([
            app.topAnchor.constraint(equalTo: view.topAnchor),
            app.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            app.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            app.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        app.cacheOptions = .init(location: .off, images: .off)
        app.handle("palette.http") { [weak self] input in
            guard let self else { throw BridgeError.unavailable }
            return try await self.transport.send(input)
        }
        app.handle("palette.photo") { input in
            guard let args = input as? [String: Any], let encoded = args["data"] as? String,
                  let bytes = Data(base64Encoded: encoded), bytes.count <= 40 * 1024 * 1024,
                  let image = UIImage(data: bytes), let turns = args["turns"] as? Int,
                  let square = args["square"] as? Bool else { throw BridgeError.invalidRequest }
            return try Self.render(image, turns: turns, square: square)
        }
        app.handle("palette.camera") { [weak self] _ in
            guard let self else { throw BridgeError.unavailable }
            return try await self.takePhoto() as Any? ?? NSNull()
        }
        do {
            guard let bundle = Bundle.main.url(forResource: "bundle", withExtension: "nshc", subdirectory: "ClientBundle")
            else { throw BridgeError.unavailable }
            try app.loadBundle(at: bundle)
        } catch {
            let label = UILabel()
            label.text = "无法启动衣谱客户端"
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
            completion?.resume(returning: try Self.render(image, turns: 0, square: false))
        } catch {
            completion?.resume(throwing: error)
        }
    }

    private static func render(_ image: UIImage, turns: Int, square: Bool) throws -> String {
        guard (0...3).contains(turns), image.size.width >= 1, image.size.height >= 1 else {
            throw BridgeError.invalidRequest
        }
        let side = min(image.size.width, image.size.height)
        let crop = square ? CGSize(width: side, height: side) : image.size
        let scale = min(1, 2048 / max(crop.width, crop.height), sqrt(4_000_000 / (crop.width * crop.height)))
        let width = max(1, floor(crop.width * scale))
        let height = max(1, floor(crop.height * scale))
        let output = turns % 2 == 0 ? CGSize(width: width, height: height) : CGSize(width: height, height: width)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let jpeg = UIGraphicsImageRenderer(size: output, format: format).jpegData(withCompressionQuality: 0.88) { renderer in
            UIColor.white.setFill()
            renderer.fill(CGRect(origin: .zero, size: output))
            let context = renderer.cgContext
            context.translateBy(x: output.width / 2, y: output.height / 2)
            context.rotate(by: CGFloat(turns) * .pi / 2)
            let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
            image.draw(in: CGRect(x: -size.width / 2, y: -size.height / 2, width: size.width, height: size.height))
        }
        guard jpeg.count <= 8 * 1024 * 1024 else { throw BridgeError.badResponse }
        return jpeg.base64EncodedString()
    }
}
