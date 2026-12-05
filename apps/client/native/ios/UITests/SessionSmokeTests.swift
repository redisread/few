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
    func testCreatesAndEditsAnOutfitDraft() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = XCUIApplication()
        app.launch()
        if app.buttons["退出登录"].waitForExistence(timeout: 2) {
            app.buttons["退出登录"].tap()
        }
        try login(app, email: accounts.first, password: accounts.password)
        tapButton("穿搭", in: app)
        tapButton("新建穿搭", in: app)
        tapButton("上装", in: app)
        tapButton("添加 \(accounts.privateItem)", in: app)
        tapButton("保存草稿", in: app)
        XCTAssertTrue(app.staticTexts["未命名穿搭"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts[accounts.privateItem].exists)
        tapButton("编辑穿搭", in: app)
        tapButton("移除 \(accounts.privateItem)", in: app)
        tapButton("保存草稿", in: app)
        XCTAssertTrue(app.staticTexts["尚未加入衣物"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.staticTexts[accounts.privateItem].exists)
        tapButton("退出登录", in: app, scrollDown: false)
    }

    @MainActor
    func testClearsAndRestoresAnItemFromTrash() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = XCUIApplication()
        app.launch()
        if app.buttons["退出登录"].waitForExistence(timeout: 2) {
            app.buttons["退出登录"].tap()
        }
        try login(app, email: accounts.first, password: accounts.password)
        tapButton(accounts.privateItem, in: app)
        tapButton("清理衣物", in: app)
        tapButton("确认清理", in: app)
        tapButton("清理历史", in: app, scrollDown: false)
        tapButton("恢复 \(accounts.privateItem)", in: app)
        tapButton("恢复为在用", in: app)
        XCTAssertTrue(app.staticTexts["暂无已清理衣物"].waitForExistence(timeout: 15))
        tapButton("返回衣橱", in: app, scrollDown: false)
        tapButton(accounts.privateItem, in: app)
        tapButton("移入回收站", in: app)
        tapButton("仅删除这件衣物", in: app)
        tapButton("回收站", in: app, scrollDown: false)
        tapButton("单项恢复 \(accounts.privateItem)", in: app)
        tapButton("确认恢复", in: app)
        XCTAssertTrue(app.staticTexts["恢复完成"].waitForExistence(timeout: 15))
        tapButton("完成", in: app)
        XCTAssertTrue(app.staticTexts["回收站为空"].waitForExistence(timeout: 15))
        tapButton("返回衣橱", in: app, scrollDown: false)
        XCTAssertTrue(app.buttons[accounts.privateItem].waitForExistence(timeout: 15))
        tapButton("退出登录", in: app, scrollDown: false)
    }

    @MainActor
    private func tapButton(_ label: String, in app: XCUIApplication, scrollDown: Bool = true) {
        let button = app.buttons[label]
        XCTAssertTrue(button.waitForExistence(timeout: 15), label)
        for _ in 0..<5 where !button.isHittable {
            if scrollDown { app.swipeUp() } else { app.swipeDown() }
        }
        XCTAssertTrue(button.isHittable, label)
        button.tap()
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
