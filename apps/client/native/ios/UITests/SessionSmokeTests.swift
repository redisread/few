import XCTest

final class SessionSmokeTests: XCTestCase {
    private struct Accounts: Decodable {
        let first: String
        let second: String
        let password: String
        let privateItem: String
        let editableItem: String
        let clearedItem: String?
        let cropItem: String?
    }

    @MainActor
    func testRestoresSessionOnRelaunchAndSwitchesAccounts() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()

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
        signOut(app)
        try login(app, email: accounts.second, password: accounts.password)
        XCTAssertTrue(app.staticTexts["衣橱暂无衣物"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.images[accounts.privateItem].exists)
        XCTAssertFalse(app.buttons[accounts.privateItem].exists)
        signOut(app)
        XCTAssertTrue(app.staticTexts["登录衣橱"].waitForExistence(timeout: 15))
    }

    @MainActor
    func testScrollsWardrobeListAndLoadsPrivateImage() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        XCTAssertTrue(app.staticTexts["我的衣橱"].waitForExistence(timeout: 15))
        let item = app.buttons[accounts.privateItem]
        XCTAssertTrue(item.waitForExistence(timeout: 15))
        item.swipeUp()
        XCTAssertTrue(item.waitForExistence(timeout: 15))
        let screenshot = XCTAttachment(screenshot: app.screenshot())
        screenshot.name = "wardrobe-list-after-scroll"
        screenshot.lifetime = .keepAlways
        add(screenshot)
        item.tap()
        XCTAssertTrue(app.images[accounts.privateItem].waitForExistence(timeout: 30))
        signOut(app)
    }

    @MainActor
    func testCreatesAndEditsAnOutfitDraft() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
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
        signOut(app)
    }

    @MainActor
    func testClearsAndRestoresAnItemFromTrash() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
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
        tapButton("我的", in: app, scrollDown: false)
        tapButton("回收站", in: app)
        tapButton("单项恢复 \(accounts.privateItem)", in: app)
        tapButton("确认恢复", in: app)
        XCTAssertTrue(app.staticTexts["恢复完成"].waitForExistence(timeout: 15))
        tapButton("完成", in: app)
        XCTAssertTrue(app.staticTexts["回收站为空"].waitForExistence(timeout: 15))
        tapButton("返回我的", in: app, scrollDown: false)
        tapButton("衣橱", in: app, scrollDown: false)
        XCTAssertTrue(app.buttons[accounts.privateItem].waitForExistence(timeout: 15))
        signOut(app)
    }

    @MainActor
    func testUpdatesAccountNameAndReturnsFromTrash() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        tapButton("我的", in: app)
        let name = app.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 15))
        let previous = try XCTUnwrap(name.value as? String)
        let updated = "Palette NSH QA " + String(UUID().uuidString.prefix(6))
        name.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
        name.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: previous.count + 8))
        let clearedName = XCTNSPredicateExpectation(
            predicate: NSPredicate(format: "value == ''"),
            object: name,
        )
        XCTAssertEqual(XCTWaiter.wait(for: [clearedName], timeout: 15), .completed)
        name.typeText(updated + "\n")
        XCTAssertTrue(app.staticTexts["资料已保存"].waitForExistence(timeout: 15))
        tapButton("回收站", in: app)
        XCTAssertTrue(app.staticTexts["回收站为空"].waitForExistence(timeout: 15))
        tapButton("返回我的", in: app, scrollDown: false)
        tapButton("衣橱", in: app, scrollDown: false)
        tapButton("我的", in: app)
        let refreshedName = app.textFields.firstMatch
        XCTAssertTrue(refreshedName.waitForExistence(timeout: 15))
        XCTAssertEqual(refreshedName.value as? String, updated)
        tapButton("退出登录", in: app)
        XCTAssertTrue(app.staticTexts["登录衣橱"].waitForExistence(timeout: 15))
    }

    @MainActor
    func testSwitchesMainSectionsAndFiltersStatistics() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
        try login(app, email: accounts.second, password: accounts.password)
        tapButton("穿搭", in: app, scrollDown: false)
        XCTAssertTrue(app.buttons["新建穿搭"].waitForExistence(timeout: 15))
        tapButton("统计", in: app, scrollDown: false)
        XCTAssertTrue(app.staticTexts["衣橱统计"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["暂无在用衣物。"].waitForExistence(timeout: 15))
        tapButton("去添加衣物", in: app, scrollDown: false)
        tapButton("返回统计", in: app)
        XCTAssertTrue(app.staticTexts["衣橱统计"].waitForExistence(timeout: 15))
        tapButton("近30天", in: app)
        XCTAssertTrue(app.staticTexts["范围内已清理 0 件"].waitForExistence(timeout: 15))
        tapButton("我的", in: app, scrollDown: false)
        XCTAssertTrue(app.staticTexts["账号资料"].waitForExistence(timeout: 15))
        tapButton("衣橱", in: app, scrollDown: false)
        XCTAssertTrue(app.staticTexts["我的衣橱"].waitForExistence(timeout: 15))
        signOut(app)
    }

    @MainActor
    func testEditsWardrobeItemAndReloadsPrivatePhoto() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        let alternate = "Palette Edit QA"
        let item = app.buttons.matching(NSPredicate(
            format: "label == %@ OR label == %@",
            accounts.editableItem,
            alternate
        )).firstMatch
        XCTAssertTrue(item.waitForExistence(timeout: 15))
        let initial = item.label
        tapButton(initial, in: app)
        XCTAssertTrue(app.buttons["编辑衣物"].waitForExistence(timeout: 30), "编辑衣物")
        tapButton("编辑衣物", in: app)
        let name = app.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 15))
        let original = try XCTUnwrap(name.value as? String)
        XCTAssertEqual(original, initial)
        let updated = initial == accounts.editableItem ? alternate : accounts.editableItem
        name.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
        name.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: original.count + 8))
        let clearedName = XCTNSPredicateExpectation(
            predicate: NSPredicate(format: "value == ''"),
            object: name,
        )
        XCTAssertEqual(XCTWaiter.wait(for: [clearedName], timeout: 15), .completed)
        name.typeText(updated + "\n")
        let updatedName = XCTNSPredicateExpectation(
            predicate: NSPredicate(format: "value == %@", updated),
            object: name,
        )
        XCTAssertEqual(XCTWaiter.wait(for: [updatedName], timeout: 15), .completed)
        let purchaseDate = app.descendants(matching: .any).matching(
            NSPredicate(format: "identifier == %@", "palette-input-purchased-on")
        ).firstMatch
        for _ in 0..<8 where !purchaseDate.exists || !purchaseDate.isHittable {
            app.swipeUp()
        }
        XCTAssertTrue(purchaseDate.waitForExistence(timeout: 15))
        XCTAssertTrue(purchaseDate.isHittable)
        purchaseDate.tap()
        let dateFormatter = DateFormatter()
        dateFormatter.locale = Locale(identifier: "zh_CN")
        dateFormatter.calendar = Calendar(identifier: .gregorian)
        dateFormatter.dateFormat = "yyyy-MM-dd"
        let today = app.buttons[dateFormatter.string(from: Date())]
        XCTAssertTrue(today.waitForExistence(timeout: 15), "日历日期选项")
        let sheetScreenshot = XCTAttachment(screenshot: app.screenshot())
        sheetScreenshot.name = "purchase-date-picker-sheet-iphone-18-pro"
        sheetScreenshot.lifetime = .keepAlways
        add(sheetScreenshot)
        today.tap()
        let clearPurchaseDate = app.descendants(matching: .any).matching(
            NSPredicate(format: "label == %@", "清除购入日期")
        ).firstMatch
        XCTAssertTrue(clearPurchaseDate.waitForExistence(timeout: 15), "清除购入日期")
        let selectedScreenshot = XCTAttachment(screenshot: app.screenshot())
        selectedScreenshot.name = "purchase-date-selected-clear-iphone-18-pro"
        selectedScreenshot.lifetime = .keepAlways
        add(selectedScreenshot)
        clearPurchaseDate.tap()
        XCTAssertFalse(clearPurchaseDate.waitForExistence(timeout: 2), "清除后隐藏清除操作")
        purchaseDate.tap()
        XCTAssertTrue(today.waitForExistence(timeout: 15), "清除后重新打开日历")
        today.tap()
        tapButton("保存衣物", in: app)
        XCTAssertTrue(app.staticTexts[updated].waitForExistence(timeout: 30))
        XCTAssertTrue(app.images[updated].waitForExistence(timeout: 30))
        tapButton("返回衣橱", in: app, scrollDown: false)
        tapButton(updated, in: app)
        XCTAssertTrue(app.images[updated].waitForExistence(timeout: 30))
        signOut(app)
    }

    @MainActor
    func testCapturesClothingFormEvidence() throws {
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        tapButton("录入衣物", in: app, scrollDown: false)
        XCTAssertTrue(app.staticTexts["补充可选信息"].waitForExistence(timeout: 15))
        keepScreenshot(app, named: "clothing-create-form-optional-fields-iphone-18-pro")

        tapButton("保存衣物", in: app)
        XCTAssertTrue(app.staticTexts["请填写衣物名称"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["请选择衣物类型"].exists)
        keepScreenshot(app, named: "clothing-create-validation-errors-iphone-18-pro")

        app.staticTexts["我的衣橱"].tap()
        let typeControl = app.descendants(matching: .any)["palette-input-item-type"].firstMatch
        XCTAssertTrue(typeControl.waitForExistence(timeout: 15))
        typeControl.tap()
        let typeSearch = app.descendants(matching: .any)["palette-input-item-type-search"].firstMatch
        XCTAssertTrue(typeSearch.waitForExistence(timeout: 15))
        typeSearch.tap()
        typeSearch.typeText("shirt")
        let shirtType = app.buttons["衬衫"]
        XCTAssertTrue(shirtType.waitForExistence(timeout: 15))
        XCTAssertTrue(shirtType.isHittable, "类型选项没有被键盘遮挡")
        keepScreenshot(app, named: "clothing-type-selection-expanded-iphone-18-pro")
        shirtType.tap()

        tapButton("选择颜色", in: app)
        let blue = app.buttons["蓝色"]
        XCTAssertTrue(blue.waitForExistence(timeout: 15))
        for _ in 0..<8 where !blue.isHittable {
            app.swipeUp()
        }
        keepScreenshot(app, named: "clothing-color-selection-expanded-iphone-18-pro")
        blue.tap()
        tapButton("自定义颜色（十六进制）", in: app)
        let customColor = app.descendants(matching: .any)["palette-input-color-hex"].firstMatch
        XCTAssertTrue(customColor.waitForExistence(timeout: 15))
        for _ in 0..<8 where !customColor.isHittable {
            app.swipeUp()
        }
        XCTAssertTrue(customColor.isHittable)
        keepScreenshot(app, named: "clothing-custom-color-expanded-iphone-18-pro")
    }

    @MainActor
    func testCreatesAndSelectsScenesInBothItemForms() throws {
        continueAfterFailure = false
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        let suffix = String(UUID().uuidString.prefix(4))
        let item = "Scene QA " + suffix
        let first = "Hiking " + suffix
        let second = "Travel " + suffix

        func enter(_ id: String, _ value: String) {
            let field = app.descendants(matching: .any)[id].firstMatch
            XCTAssertTrue(field.waitForExistence(timeout: 15), id)
            for _ in 0..<5 where !field.isHittable {
                app.swipeUp()
            }
            XCTAssertTrue(field.isHittable, id)
            field.tap()
            field.typeText(value + "\n")
        }

        func create(_ scene: String) {
            tapButton("新增场景", in: app)
            enter("palette-input-scene-name", scene)
            XCTAssertTrue(app.buttons[scene].waitForExistence(timeout: 30))
            tapButton("保存衣物", in: app)
        }

        tapButton("录入衣物", in: app)
        enter("palette-input-item-name", item)
        let typeControl = app.descendants(matching: .any)["palette-input-item-type"].firstMatch
        XCTAssertTrue(typeControl.waitForExistence(timeout: 15))
        typeControl.tap()
        let typeSearch = app.descendants(matching: .any)["palette-input-item-type-search"].firstMatch
        XCTAssertTrue(typeSearch.waitForExistence(timeout: 15))
        typeSearch.tap()
        typeSearch.typeText("shirt")
        tapButton("衬衫", in: app)
        create(first)
        tapButton("编辑衣物", in: app)
        create(second)
        tapButton("返回衣橱", in: app, scrollDown: false)
        tapButton(item, in: app)
        func sceneVisible(_ label: String) -> Bool {
            app.staticTexts[label].exists || app.buttons[label].exists
        }
        for _ in 0..<3 {
            for _ in 0..<20 where !sceneVisible(first) || !sceneVisible(second) {
                app.swipeUp()
            }
            if sceneVisible(first) && sceneVisible(second) {
                break
            }
            tapButton("返回衣橱", in: app, scrollDown: false)
            tapButton(item, in: app)
        }
        XCTAssertTrue(sceneVisible(first))
        XCTAssertTrue(sceneVisible(second))
        signOut(app)
    }

    @MainActor
    func testEditsClearedItemAndReopensHistoryDetail() throws {
        continueAfterFailure = false
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        guard let item = accounts.clearedItem else {
            throw XCTSkip("Generate the optional history fixture using local-accounts.mjs --history.")
        }
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        tapButton("清理历史", in: app)
        tapButton("查看 " + item, in: app)
        XCTAssertTrue(app.staticTexts["2026年4月16日 · 捐赠"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.images[item + " · 图片 2"].waitForExistence(timeout: 15))
        tapButton("编辑衣物", in: app, scrollDown: false)
        tapButton("将图片 2 设为主图", in: app)
        let notes = app.descendants(matching: .any)["palette-input-item-notes"].firstMatch
        for _ in 0..<8 where !notes.exists || !notes.isHittable {
            app.swipeUp()
        }
        XCTAssertTrue(notes.isHittable)
        let value = "History iOS " + String(UUID().uuidString.prefix(4))
        notes.tap()
        if let previous = app.textViews.firstMatch.value as? String, !previous.isEmpty {
            notes.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: previous.count))
        }
        notes.typeText(value)
        XCTAssertEqual(app.textViews.firstMatch.value as? String, value)
        let price = try XCTUnwrap(app.textFields.allElementsBoundByIndex.last)
        XCTAssertTrue(price.isHittable)
        price.tap()
        price.typeText("\n")
        let save = app.buttons["保存衣物"]
        for _ in 0..<6 where !save.exists || !save.isHittable {
            app.swipeUp()
        }
        tapButton("保存衣物", in: app)
        XCTAssertTrue(app.staticTexts[value].waitForExistence(timeout: 15))
        tapButton("返回清理历史", in: app, scrollDown: false)
        tapButton("查看 " + item, in: app)
        XCTAssertTrue(app.staticTexts[value].waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["2026年4月16日 · 捐赠"].exists)
        tapButton("返回清理历史", in: app, scrollDown: false)
        tapButton("返回衣橱", in: app, scrollDown: false)
        XCTAssertFalse(app.buttons[item].exists)
    }

    @MainActor
    func testKeepsFocusedBottomFieldVisibleWhenKeyboardOpens() throws {
        continueAfterFailure = false
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        guard let item = accounts.clearedItem else {
            throw XCTSkip("Generate the optional history fixture using local-accounts.mjs --history.")
        }
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        tapButton("清理历史", in: app)
        tapButton("查看 " + item, in: app)
        tapButton("编辑衣物", in: app)
        let notes = app.descendants(matching: .any)["palette-input-item-notes"].firstMatch
        for _ in 0..<8 where !notes.exists || !notes.isHittable {
            app.swipeUp()
        }
        XCTAssertTrue(notes.isHittable)
        notes.tap()
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 10))
        RunLoop.current.run(until: Date().addingTimeInterval(1))
        XCTAssertLessThanOrEqual(notes.frame.maxY, keyboard.frame.minY + 4)
        let screenshot = XCTAttachment(screenshot: app.screenshot())
        screenshot.name = "keyboard-bottom-field-visible-375x667"
        screenshot.lifetime = .keepAlways
        add(screenshot)
        app.terminate()
    }

    @MainActor
    func testCropsPrivatePhotoAndReopensDetail() throws {
        continueAfterFailure = false
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(Accounts.self, from: Data(contentsOf: fixture))
        guard let item = accounts.cropItem else {
            throw XCTSkip("Generate the optional crop fixture using local-accounts.mjs --crop.")
        }
        let app = launchSignedOut()
        try login(app, email: accounts.first, password: accounts.password)
        tapButton(item, in: app)
        tapButton("编辑衣物", in: app)
        tapButton("裁剪图片 1", in: app)
        tapButton("4:3", in: app)
        tapButton("旋转 90°", in: app)
        for (before, position, after) in [
            ("放大 1.00×", 0.5, "放大 2.00×"),
            ("垂直位置 50%", 0.0, "垂直位置 0%"),
        ] {
            let label = app.staticTexts[before]
            XCTAssertTrue(label.waitForExistence(timeout: 10), before)
            for _ in 0..<5 where !label.isHittable { app.swipeDown() }
            XCTAssertTrue(label.isHittable, before)
            // NSH draws its own slider track below the accessible value label.
            let y = label.frame.maxY - app.frame.minY + 24
            let origin = app.coordinate(withNormalizedOffset: .zero)
            let center = origin.withOffset(CGVector(dx: app.frame.width / 2, dy: y))
            if position == 0.5 {
                center.tap()
            } else {
                let edge = origin.withOffset(CGVector(dx: position == 0 ? 20 : app.frame.width - 20, dy: y))
                center.press(forDuration: 0.1, thenDragTo: edge)
            }
            XCTAssertTrue(app.staticTexts[after].waitForExistence(timeout: 5), after)
        }
        let horizontal = app.staticTexts["水平位置 50%"]
        XCTAssertTrue(horizontal.isHittable)
        let trackY = horizontal.frame.maxY - app.frame.minY + 24
        let origin = app.coordinate(withNormalizedOffset: .zero)
        let center = origin.withOffset(CGVector(dx: app.frame.width / 2, dy: trackY))
        let leftEdge = origin.withOffset(CGVector(dx: 20, dy: trackY))
        let leftThumb = origin.withOffset(CGVector(dx: 28, dy: trackY))
        let rightEdge = origin.withOffset(CGVector(dx: app.frame.width - 20, dy: trackY))
        center.press(forDuration: 0.05, thenDragTo: leftEdge)
        XCTAssertTrue(app.staticTexts["水平位置 0%"].exists)
        leftThumb.press(forDuration: 0.05, thenDragTo: rightEdge)
        XCTAssertTrue(app.staticTexts["水平位置 100%"].exists)
        let apply = app.buttons["应用调整"]
        if !apply.isEnabled {
            let enabled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: apply)
            XCTAssertEqual(XCTWaiter.wait(for: [enabled], timeout: 5), .completed)
        }
        apply.tap()
        let boundary = app.buttons["裁剪图片 3"]
        for _ in 0..<6 where !boundary.exists || !boundary.isHittable { app.swipeUp() }
        tapButton("裁剪图片 3", in: app)
        tapButton("4:3", in: app)
        let zoom = app.staticTexts["放大 1.00×"]
        XCTAssertTrue(zoom.isHittable)
        let zoomY = zoom.frame.maxY - app.frame.minY + 24
        let zoomX = 28 + (app.frame.width - 56) * 0.05
        origin.withOffset(CGVector(dx: zoomX, dy: zoomY)).tap()
        XCTAssertTrue(app.staticTexts["放大 1.10×"].exists)
        tapButton("应用调整", in: app)
        let save = app.buttons["保存衣物"]
        for _ in 0..<6 where !save.exists || !save.isHittable { app.swipeUp() }
        tapButton("保存衣物", in: app)
        XCTAssertTrue(app.images[item].waitForExistence(timeout: 15))
        app.terminate()
        app.launch()
        tapButton(item, in: app)
        XCTAssertTrue(app.images[item].waitForExistence(timeout: 15))
        XCTAssertTrue(app.images[item + " · 图片 2"].exists)
        signOut(app)
    }

    @MainActor
    func testRegistersAndVerifiesEmail() async throws {
        struct RegistrationAccounts: Decodable {
            let first: String
            let second: String
            let password: String
            let registration: Bool?
            let mailboxKey: String?
        }
        continueAfterFailure = false
        let fixture = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Accounts", withExtension: "json"))
        let accounts = try JSONDecoder().decode(RegistrationAccounts.self, from: Data(contentsOf: fixture))
        guard accounts.registration == true, let mailboxKey = accounts.mailboxKey else {
            throw XCTSkip("Use registration-native.mjs to seed local registration accounts.")
        }
        let before = try await registrationMail(email: accounts.first, key: mailboxKey)
        XCTAssertTrue(before.isEmpty, "test mailbox starts empty")
        let app = launchSignedOut()
        tapButton("注册账号", in: app)
        let email = app.textFields.firstMatch
        let password = app.secureTextFields.firstMatch
        XCTAssertTrue(email.waitForExistence(timeout: 10))
        email.tap()
        email.typeText(accounts.first)
        password.tap()
        password.typeText(accounts.password)
        XCTAssertEqual((password.value as? String)?.count, accounts.password.count, "注册密码已输入")
        password.typeText("\n")
        XCTAssertTrue(app.staticTexts["验证邮箱"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.staticTexts["我的衣橱"].exists)
        if !app.buttons["返回登录"].isHittable {
            // iOS may overlay the system save-password sheet without exposing
            // its “Later” button in the app's accessibility tree.
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.30, dy: 0.615)).tap()
        }
        tapButton("返回登录", in: app, scrollDown: false)
        try login(app, email: accounts.first, password: accounts.password)
        XCTAssertTrue(app.staticTexts["请先验证邮箱，再返回衣谱登录。"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.staticTexts["我的衣橱"].exists)
        tapButton("重发验证邮件", in: app)
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", "如果这个邮箱需要验证")).firstMatch.waitForExistence(timeout: 15))
        try await verifyRegistrationMail(email: accounts.first, key: mailboxKey)
        tapButton("返回登录", in: app, scrollDown: false)
        try login(app, email: accounts.first, password: accounts.password)
        XCTAssertTrue(app.staticTexts["衣橱暂无衣物"].waitForExistence(timeout: 15))
        tapButton("我的", in: app)
        XCTAssertTrue(app.staticTexts["登录邮箱：" + accounts.first].waitForExistence(timeout: 15))
        tapButton("退出登录", in: app)
        try login(app, email: accounts.second, password: accounts.password)
        XCTAssertTrue(app.staticTexts["衣橱暂无衣物"].waitForExistence(timeout: 15))
        signOut(app)
    }

    private final class RefuseMailboxRedirect: NSObject, URLSessionTaskDelegate, Sendable {
        func urlSession(
            _ session: URLSession,
            task: URLSessionTask,
            willPerformHTTPRedirection response: HTTPURLResponse,
            newRequest request: URLRequest,
            completionHandler: @escaping @Sendable (URLRequest?) -> Void
        ) {
            completionHandler(nil)
        }
    }

    @MainActor
    private func registrationMail(email: String, key: String) async throws -> [String] {
        let endpoint = try XCTUnwrap(URL(string: "http://localhost:5191/api/__nsh-registration-test/mail"))
        var request = URLRequest(url: endpoint, timeoutInterval: 5)
        request.httpMethod = "POST"
        request.setValue(key, forHTTPHeaderField: "X-NSH-Registration-Test")
        request.httpBody = Data(email.utf8)
        let session = URLSession(configuration: .ephemeral, delegate: RefuseMailboxRedirect(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        let (body, response) = try await session.data(for: request)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        return try JSONDecoder().decode([String].self, from: body)
    }

    @MainActor
    private func verifyRegistrationMail(email: String, key: String) async throws {
        let messages = try await registrationMail(email: email, key: key)
        XCTAssertEqual(messages.count, 3, "registration, blocked login and explicit resend")
        let message = try XCTUnwrap(messages.last)
        let link = try XCTUnwrap(message.split(whereSeparator: \.isWhitespace).first { $0.hasPrefix("http://") })
        let url = try XCTUnwrap(URL(string: String(link)))
        XCTAssertEqual(url.scheme, "http")
        XCTAssertEqual(url.host, "localhost")
        XCTAssertEqual(url.port, 5191)
        XCTAssertEqual(url.path, "/api/auth/verify-email")
        let (_, landing) = try await URLSession.shared.data(from: url)
        XCTAssertEqual((landing as? HTTPURLResponse)?.statusCode, 200)
        XCTAssertEqual(landing.url?.absoluteString, "http://localhost:5191/login?verified=1")
    }

    @MainActor
    private func launchSignedOut() -> XCUIApplication {
        let app = XCUIApplication()
        for _ in 0..<2 {
            app.terminate()
            app.launch()
            if app.staticTexts["登录衣橱"].waitForExistence(timeout: 30) {
                return app
            }
            if app.buttons["检查会话"].waitForExistence(timeout: 5) {
                app.buttons["检查会话"].tap()
                if app.staticTexts["登录衣橱"].waitForExistence(timeout: 30) {
                    return app
                }
            }
            if app.buttons["重试退出"].waitForExistence(timeout: 5) {
                app.buttons["重试退出"].tap()
                if app.staticTexts["登录衣橱"].waitForExistence(timeout: 30) {
                    return app
                }
            }
            if app.buttons["我的"].waitForExistence(timeout: 30) {
                signOut(app)
                return app
            }
        }
        XCTFail("登录状态未确定")
        return app
    }

    @MainActor
    private func signOut(_ app: XCUIApplication) {
        tapButton("我的", in: app, scrollDown: false)
        tapButton("退出登录", in: app)
        let loginPage = app.staticTexts["登录衣橱"]
        if loginPage.waitForExistence(timeout: 15) {
            return
        }
        for _ in 0..<3 {
            if app.buttons["检查会话"].waitForExistence(timeout: 5) {
                app.buttons["检查会话"].tap()
            }
            if loginPage.waitForExistence(timeout: 15) {
                return
            }
            if app.buttons["重试退出"].waitForExistence(timeout: 5) {
                app.buttons["重试退出"].tap()
            }
            if loginPage.waitForExistence(timeout: 15) {
                return
            }
        }
        XCTAssertTrue(loginPage.exists, "退出后未回到登录页")
    }

    @MainActor
    private func keepScreenshot(_ app: XCUIApplication, named name: String) {
        let screenshot = XCTAttachment(screenshot: app.screenshot())
        screenshot.name = name
        screenshot.lifetime = .keepAlways
        add(screenshot)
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
        XCTAssertTrue(passwordField.waitForExistence(timeout: 15))
        let nativeEmail = app.textFields.firstMatch
        let nativePassword = app.secureTextFields.firstMatch
        XCTAssertTrue(nativeEmail.waitForExistence(timeout: 15))
        XCTAssertTrue(nativePassword.waitForExistence(timeout: 15))
        if nativeEmail.value as? String != email {
            nativeEmail.tap()
            nativeEmail.typeText(email)
        }
        XCTAssertEqual((nativeEmail.value as? String)?.count, email.count, "邮箱字段已经输入")
        nativePassword.tap()
        nativePassword.typeText(password)
        XCTAssertEqual((nativePassword.value as? String)?.count, password.count, "密码字段已经输入")
        nativePassword.typeText("\n")
        let rateLimited = app.staticTexts["Too many requests. Please try again later."]
        guard rateLimited.waitForExistence(timeout: 15) else { return }

        for _ in 0..<2 {
            RunLoop.current.run(until: Date().addingTimeInterval(11))
            app.terminate()
            app.launch()
            if !emailField.waitForExistence(timeout: 15) {
                if app.buttons["我的"].waitForExistence(timeout: 15) {
                    signOut(app)
                } else if app.buttons["检查会话"].waitForExistence(timeout: 5) {
                    app.buttons["检查会话"].tap()
                } else if app.buttons["重试退出"].waitForExistence(timeout: 5) {
                    app.buttons["重试退出"].tap()
                }
            }
            if !emailField.waitForExistence(timeout: 15) || !passwordField.waitForExistence(timeout: 15) {
                continue
            }
            if nativeEmail.value as? String != email {
                nativeEmail.tap()
                nativeEmail.typeText(email)
            }
            nativePassword.tap()
            nativePassword.typeText(password)
            nativePassword.typeText("\n")
            if !rateLimited.waitForExistence(timeout: 15) { return }
        }
        XCTFail("登录被限流后未恢复登录页")
    }
}
