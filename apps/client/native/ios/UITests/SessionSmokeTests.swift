import XCTest

final class SessionSmokeTests: XCTestCase {
    private struct Accounts: Decodable {
        let first: String
        let second: String
        let password: String
        let privateItem: String
    }

    @MainActor
    func testRestoresSessionOnRelaunchAndSwitchesAccounts() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = XCUIApplication()
        app.launch()
        if app.buttons["退出登录"].waitForExistence(timeout: 2) {
            app.buttons["退出登录"].tap()
        }

        try login(app, email: accounts.first, password: accounts.password)
        let wardrobe = app.staticTexts["我的衣橱"]
        if !wardrobe.waitForExistence(timeout: 15) {
            let visibleMessages = app.staticTexts.allElementsBoundByIndex.map(\.label)
            XCTFail("登录未到达衣橱，当前文字：\(visibleMessages)")
            return
        }
        app.terminate()
        app.launch()
        XCTAssertTrue(app.staticTexts["我的衣橱"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.staticTexts["登录衣橱"].exists)
        let item = app.buttons[accounts.privateItem]
        XCTAssertTrue(item.waitForExistence(timeout: 15))
        item.tap()
        XCTAssertTrue(app.images[accounts.privateItem].waitForExistence(timeout: 15))
        app.buttons["退出登录"].tap()
        try login(app, email: accounts.second, password: accounts.password)
        XCTAssertTrue(app.staticTexts["衣橱暂无衣物"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.images[accounts.privateItem].exists)
        XCTAssertFalse(app.buttons[accounts.privateItem].exists)
        app.buttons["退出登录"].tap()
        XCTAssertTrue(app.staticTexts["登录衣橱"].waitForExistence(timeout: 15))
    }

    @MainActor
    private func login(_ app: XCUIApplication, email: String, password: String) throws {
        let emailField = app.descendants(matching: .any)["palette-input-email"].firstMatch
        let passwordField = app.descendants(matching: .any)["palette-input-password"].firstMatch
        XCTAssertTrue(emailField.waitForExistence(timeout: 15))
        XCTAssertTrue(passwordField.exists)
        let nativeEmail = app.textFields.firstMatch
        let nativePassword = app.secureTextFields.firstMatch
        XCTAssertTrue(nativeEmail.exists)
        XCTAssertTrue(nativePassword.exists)
        nativeEmail.tap()
        nativeEmail.typeText(email)
        XCTAssertEqual((nativeEmail.value as? String)?.count, email.count, "邮箱字段已经输入")
        nativePassword.tap()
        nativePassword.typeText(password)
        XCTAssertEqual((nativePassword.value as? String)?.count, password.count, "密码字段已经输入")
        nativePassword.typeText("\n")
    }
}
